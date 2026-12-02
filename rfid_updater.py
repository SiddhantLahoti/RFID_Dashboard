import re
import openpyxl

INPUT_FILE = "RFID FINAL FILE.xlsx"
OUTPUT_FILE = "RFID FINAL FILE - Updated.xlsx"
SHEET_NAME = "DETAILS"
HEADER_ROW = 5
START_ROW = 6


def transform_location(val: str) -> str:
    s = str(val)

    # 1. Add space in EUFR -> EU FR
    s = re.sub(r"EUFR", "EU FR", s, flags=re.IGNORECASE)

    # 2. COLLECTION / Callection -> Collection
    s = re.sub(r"\bc[ao]llection\b", "Collection", s, flags=re.IGNORECASE)

    # 3. COL -> Color (word boundary prevents touching 'Collection')
    s = re.sub(r"\bcol\b", "Color", s, flags=re.IGNORECASE)

    # 4. BASIC -> Basic
    s = re.sub(r"\bbasic\b", "Basic", s, flags=re.IGNORECASE)

    # 5. Single trailing digit after hyphen (e.g., -1 -> -01, -2 -> -02)
    s = re.sub(r"(-\s*)(\d)\s*$", r"\g<1>0\2", s)

    return s


def main():
    wb = openpyxl.load_workbook(INPUT_FILE)
    ws = wb[SHEET_NAME]

    # Locate the 'LOCATION' column dynamically from Row 5
    loc_col = None
    for col_idx in range(1, ws.max_column + 1):
        header_val = ws.cell(HEADER_ROW, col_idx).value
        if header_val and str(header_val).strip().upper() == "LOCATION":
            loc_col = col_idx
            break

    if loc_col is None:
        raise ValueError("Could not find 'LOCATION' column in Row 5.")

    changes = {}
    rows_updated = 0

    for row_idx in range(START_ROW, ws.max_row + 1):
        cell = ws.cell(row_idx, loc_col)
        if cell.value is None:
            continue

        original = str(cell.value)
        updated = transform_location(original)

        if original != updated:
            cell.value = updated
            changes[original] = updated
            rows_updated += 1

    wb.save(OUTPUT_FILE)

    print(f"Saved cleaned file to: {OUTPUT_FILE}")
    print(f"Total rows updated: {rows_updated}")
    print(f"Unique location mappings changed ({len(changes)}):\n")
    for old_val in sorted(changes.keys()):
        print(f"  {old_val!r}  -->  {changes[old_val]!r}")


if __name__ == "__main__":
    main()