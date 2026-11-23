# Charge the Carbon

A CROZ event game. Start charging the animated Carbon molecule and stop as close to 10 seconds as you can. Enter and the on-screen button both work.

From the repository root, with Python 3.10 or newer:

```powershell
python -m pip install -r carbon-charge/requirements.txt
python carbon-charge/server.py
```

Open [the game](http://127.0.0.1:8011/) on the same computer. The game, form and spreadsheet work offline once the dependency is installed.

Each registration adds one row to `outputs/carbon-leads.xlsx` with the submission time (UTC), name, company, business email and contact consent. **Try again** reuses the registration. **New player** opens a blank form. Close the workbook in Excel before accepting new registrations.

The workbook is kept outside the served directory and ignored by Git. If a CSV from the earlier version exists beside the workbook, the server imports its rows only when it first creates the workbook. Use `--port` to change the preview port or `--leads` to select a different local `.xlsx` file.
