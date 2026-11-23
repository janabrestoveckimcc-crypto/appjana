"""Serve Charge the Carbon and save booth registrations on this computer."""

import argparse
import csv
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
from tempfile import NamedTemporaryFile
from threading import Lock

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill


APP_DIR = Path(__file__).resolve().parent
DEFAULT_LEADS = APP_DIR.parent / 'outputs' / 'carbon-leads.xlsx'
FIELDS = {'firstName': 100, 'lastName': 100, 'company': 200, 'email': 254}
HEADERS = ['Captured at (UTC)', 'First name', 'Last name', 'Company', 'Business email', 'Contact consent']
write_lock = Lock()


def validate(data):
    if not isinstance(data, dict) or type(data.get('consent')) is not bool:
        raise ValueError('Invalid registration. Please check your details.')
    lead = []
    for field, maximum in FIELDS.items():
        value = data.get(field)
        if not isinstance(value, str) or not 1 <= len(value.strip()) <= maximum:
            raise ValueError('Please fill in all four fields.')
        if re.search(r'[\x00-\x1f\x7f\ud800-\udfff]', value):
            raise ValueError('Invalid character in registration.')
        lead.append(value.strip())
    if not re.fullmatch(r'[^\s@]+@[^\s@]+', lead[-1]):
        raise ValueError('Please enter a valid business email.')
    return lead


def append_row(sheet, timestamp, lead, consent):
    sheet.append([timestamp, *lead, 'Yes' if consent else 'No'])
    row = sheet.max_row
    sheet.cell(row, 1).number_format = 'yyyy-mm-dd hh:mm:ss'
    for column in range(2, 6):
        sheet.cell(row, column).data_type = 's'
    sheet.auto_filter.ref = sheet.dimensions


def create_workbook(legacy_path):
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = 'Registrations'
    sheet.append(HEADERS)
    sheet.freeze_panes = 'A2'
    for cell in sheet[1]:
        cell.font = Font(bold=True, color='FFFFFF')
        cell.fill = PatternFill('solid', fgColor='17412A')
    for column, width in zip('ABCDEF', (24, 22, 22, 30, 37, 20)):
        sheet.column_dimensions[column].width = width

    if legacy_path.exists():
        with legacy_path.open(encoding='utf-8-sig', newline='') as file:
            for row in csv.DictReader(file):
                timestamp = datetime.fromisoformat(row[HEADERS[0]]).replace(tzinfo=None)
                lead = [row[field] for field in HEADERS[1:-1]]
                append_row(sheet, timestamp, lead, row[HEADERS[-1]] == 'Yes')
    return workbook


def save_workbook(workbook, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, suffix='.xlsx', delete=False) as file:
        temporary = Path(file.name)
    try:
        workbook.save(temporary)
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


def save_lead(path, lead, consent):
    with write_lock:
        workbook = load_workbook(path) if path.exists() else create_workbook(path.with_suffix('.csv'))
        try:
            append_row(workbook['Registrations'], datetime.now(timezone.utc).replace(tzinfo=None), lead, consent)
            save_workbook(workbook, path)
        finally:
            workbook.close()


class BoothHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(APP_DIR), **kwargs)

    def send_json(self, status, payload):
        body = json.dumps(payload).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path != '/api/leads':
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        if self.headers.get_content_type() != 'application/json':
            self.send_json(HTTPStatus.UNSUPPORTED_MEDIA_TYPE, {'error': 'Expected JSON registration data.'})
            return
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if not 1 <= length <= 8192:
                raise ValueError('Invalid registration size.')
            data = json.loads(self.rfile.read(length))
            lead = validate(data)
        except (ValueError, UnicodeError):
            self.send_json(HTTPStatus.BAD_REQUEST, {'error': 'Please check your name, company and business email.'})
            return
        try:
            save_lead(self.server.leads_path, lead, data['consent'])
        except PermissionError:
            self.send_json(HTTPStatus.SERVICE_UNAVAILABLE, {'error': 'Could not save your details. Ask the booth team to close the Excel workbook and try again.'})
            return
        except (OSError, ValueError, KeyError):
            self.send_json(HTTPStatus.SERVICE_UNAVAILABLE, {'error': 'Could not save your details. Please ask a CROZ team member for help.'})
            return
        self.send_json(HTTPStatus.CREATED, {'saved': True})


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8011)
    parser.add_argument('--leads', type=Path, default=DEFAULT_LEADS)
    args = parser.parse_args()
    leads_path = args.leads.resolve()
    if leads_path.suffix.lower() != '.xlsx':
        parser.error('Choose a leads file with the .xlsx extension.')
    if leads_path.is_relative_to(APP_DIR):
        parser.error('Choose a leads file outside the public app directory.')

    with ThreadingHTTPServer(('127.0.0.1', args.port), BoothHandler) as server:
        server.leads_path = leads_path
        if not leads_path.exists() and leads_path.with_suffix('.csv').exists():
            workbook = create_workbook(leads_path.with_suffix('.csv'))
            try:
                save_workbook(workbook, leads_path)
            finally:
                workbook.close()
        print(f'Charge the Carbon at http://127.0.0.1:{args.port}/', flush=True)
        server.serve_forever()
