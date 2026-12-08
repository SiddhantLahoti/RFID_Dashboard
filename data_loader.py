import os
import json
import sqlite3
import pandas as pd
from threading import Lock
from config import (
    EXCEL_FILE, EXCEL_SHEET_NAME, EXCEL_SKIP_ROWS, DB_FILE,
    COL_RFID, COL_BAG_NO, COL_SO_NO, COL_CUSTOMER, COL_DESIGN_NO,
    COL_DESCRIPTION, COL_DIA_QLTY, COL_METAL_KT,
    COL_GROSS_WT, COL_NET_WT, COL_DIA_WT, COL_CENTER_WT,
    COL_SET_CODE, COL_CENT_SZ, COL_SUBLOCATION, COL_LOCATION, COL_SHELF, COL_SELF_LOCATION
)
from image_service import get_image_source_for_style
import re

# Static layout blueprint from "Range Shelf Lay out - final.xlsx" (7 bays x 5 shelves = 35 shelves)
# Each shelf has slots A, B, C, D with hex color, market label, category, and tray range
SHELF_LAYOUT_BLUEPRINT = {
    1:  {"A": ("#0070C0", "Basic", "Nk / Br / Bng", "1&2 / 1&2 / 1&2"), "B": ("#F4B183", "ROW", "Nk / Br / Bng", "1&2 / 1 / 1&2"), "C": ("#F4B183", "L-ROW", "Nk / Br / Bng", "1&2 / 1 / 1&2"), "D": ("#0070C0", "L-Basic", "Nk / Br / Bng", "1 / 1 / 1&2")},
    2:  {"A": ("#0070C0", "Basic", "Earring", "1 to 7"), "B": ("#F4B183", "ROW", "Earring", "1 to 6"), "C": ("#F4B183", "L-ROW", "Earring", "1 to 3"), "D": ("#0070C0", "L-Basic", "Earring", "1 to 8")},
    3:  {"A": ("#0070C0", "Basic", "Pendant", "1 & 2"), "B": ("#F4B183", "ROW", "Pendant", "1 to 8"), "C": ("#F4B183", "L-ROW", "Pendant", "1 & 2"), "D": ("#0070C0", "L-Basic", "Pendant", "1 to 3")},
    4:  {"A": ("#0070C0", "Basic", "Ring", "1 to 5"), "B": ("#F4B183", "ROW", "Ring", "1 to 4"), "C": ("#F4B183", "L-ROW", "Ring", "1 to 6"), "D": ("#0070C0", "L-Basic", "Ring", "1 to 7")},
    5:  {"A": ("#FF0000", "Basic", "New PD", ""), "B": ("#F4B183", "ROW", "Sets", "1 to 4"), "C": ("#F4B183", "L-ROW", "Sets", "1 to 5"), "D": ("#FF0000", "ROW / L-ROW", "New PD", "")},
    6:  {"A": ("#FF0000", "AUP / L-AUP", "New PD", ""), "B": ("#7030A0", "AUP", "Bangles", "1"), "C": ("#7030A0", "", "", ""), "D": ("#FF0000", "AUR / L-AUR", "New PD", "")},
    7:  {"A": ("#7030A0", "AUP", "Earring", "1 to 6"), "B": ("#FAA4DD", "AUR", "Sets", "1 to 10"), "C": ("#7030A0", "L-AUR / L-AUP", "Sets", "1 & 2 / 1"), "D": ("#7030A0", "L-AUP", "Earring", "1 to 4")},
    8:  {"A": ("#7030A0", "AUP", "Pendant", "1"), "B": ("#FAA4DD", "L-AUR", "Pendant", "1 to 6"), "C": ("#7030A0", "L-AUP", "Pendant", "1 to 11"), "D": ("#7030A0", "L-AUP", "Pendant", "12")},
    9:  {"A": ("#7030A0", "L-AUP", "Ring", "1 to 11"), "B": ("#7030A0", "L-AUP", "Ring", "12 to 22"), "C": ("#7030A0", "L-AUP", "Ring", "23 to 33"), "D": ("#7030A0", "L-AUP", "Ring", "34 to 40")},
    10: {"A": ("#7030A0", "AUP", "Ring", "1 to 7"), "B": ("#FAA4DD", "AUR", "Ring", "89 to 96"), "C": ("#FAA4DD", "L-AUR", "Ring", "1 to 11"), "D": ("#FAA4DD", "L-AUR", "Ring", "12 to 14")},
    11: {"A": ("#FAA4DD", "AUR", "Bracelet", "1 & 2"), "B": ("#FAA4DD", "AUR", "Necklace", "1 to 4"), "C": ("#FAA4DD", "AUR / L-AUR", "Bng / Nk", "1 / 1 & 2"), "D": ("#FAA4DD", "L-AUR", "Bracelet", "1 & 2")},
    12: {"A": ("#FAA4DD", "AUR", "Earring", "1 to 11"), "B": ("#FAA4DD", "AUR", "Earring", "12 to 22"), "C": ("#FAA4DD", "AUR", "Earring", "23 to 30"), "D": ("#FAA4DD", "L-AUR", "Earring", "1 to 7")},
    13: {"A": ("#FAA4DD", "AUR", "Pendant", "1 to 11"), "B": ("#FAA4DD", "AUR", "Pendant", "12 to 22"), "C": ("#FAA4DD", "AUR", "Pendant", "23 to 33"), "D": ("#FAA4DD", "AUR", "Pendant", "34 to 36")},
    14: {"A": ("#FAA4DD", "AUR", "Ring", "1 to 11"), "B": ("#FAA4DD", "AUR", "Ring", "12 to 22"), "C": ("#FAA4DD", "AUR", "Ring", "23 to 33"), "D": ("#FAA4DD", "AUR", "Ring", "34 to 44")},
    15: {"A": ("#FAA4DD", "AUR", "Ring", "45 to 55"), "B": ("#FAA4DD", "AUR", "Ring", "56 to 66"), "C": ("#FAA4DD", "AUR", "Ring", "67 to 77"), "D": ("#FAA4DD", "AUR", "Ring", "78 to 88")},
    16: {"A": ("#FFFF00", "USM", "Br / Bng", "1 & 2 / 1"), "B": ("#FFFF00", "USM", "Necklace", "1 to 4"), "C": ("#FFFF00", "L-USM", "Necklace", "1 to 9"), "D": ("#FFFF00", "L-USM", "Br / Bng", "1 & 2 / 1")},
    17: {"A": ("#FFFF00", "USM", "Earring", "1 to 9"), "B": ("#FFFF00", "L-USM", "Earring", "1 to 11"), "C": ("#FFFF00", "L-USM", "Earring", "12 to 22"), "D": ("#FFFF00", "L-USM", "Earring", "23 to 25")},
    18: {"A": ("#FFFF00", "USM", "Pendant", "1 to 7"), "B": ("#FFFF00", "", "", ""), "C": ("#FFFF00", "L-USM", "Pendant", "1 to 11"), "D": ("#FFFF00", "L-USM", "Pendant", "12 to 15")},
    19: {"A": ("#FFFF00", "USM", "Ring", "1"), "B": ("#FFFF00", "", "", ""), "C": ("#FFFF00", "", "", ""), "D": ("#FFFF00", "L-USM", "Ring", "1 to 5")},
    20: {"A": ("#FF0000", "USM / L-USM", "New PD", ""), "B": ("#FFFF00", "", "", ""), "C": ("#FFFF00", "USM", "Sets", "1"), "D": ("#FFFF00", "L-USM", "Sets", "1 to 7")},
    21: {"A": ("#92D050", "EU FR", "Br / Nk", "1 to 6 / 1"), "B": ("#92D050", "", "", ""), "C": ("#92D050", "L-EU FR", "Br / Nk", "1 & 2 / 1"), "D": ("#FF0000", "EU FR / L-EU FR", "New PD", "")},
    22: {"A": ("#92D050", "EU FR", "Earring", "1 to 13"), "B": ("#92D050", "EU FR", "Earring", "14 to 26"), "C": ("#92D050", "EU FR", "Earring", "27 to 36"), "D": ("#92D050", "L-EU FR", "Earring", "1 to 7")},
    23: {"A": ("#92D050", "EU FR", "Pendant", "1 to 13"), "B": ("#92D050", "EU FR", "Pendant", "14 to 26"), "C": ("#92D050", "EU FR", "Pendant", "27 to 32"), "D": ("#92D050", "L-EU FR", "Pendant", "1 to 7")},
    24: {"A": ("#92D050", "EU FR", "Ring", "1 to 13"), "B": ("#92D050", "EU FR", "Ring", "14 to 26"), "C": ("#92D050", "EU FR", "Ring", "27 to 33"), "D": ("#92D050", "L-EU FR", "Ring", "1 to 5")},
    25: {"A": ("#92D050", "EU FR", "Sets", "1 to 13"), "B": ("#92D050", "EU FR", "Sets", "14 to 26"), "C": ("#92D050", "EU FR", "Sets", "27 to 39"), "D": ("#92D050", "EU FR / L-EU FR", "Sets", "40 to 44 / 1 to 8")},
    26: {"A": ("#BD1DE3", "R & D", "Nk / Br / Bng", "1 / 1 / 1&2"), "B": ("#BD1DE3", "R & D", "Earring / Pendant / Ring", ""), "C": ("#009999", "Color", "Nk / Br", "1 / 1&2"), "D": ("#FF0000", "Color", "New PD", "")},
    27: {"A": ("#009999", "Color", "Earring", "1 to 11"), "B": ("#009999", "Color", "Earring", "12 to 16"), "C": ("#009999", "Color", "Pendant", "1 to 11"), "D": ("#009999", "Color / L-Color", "Pendant", "12 to 15 / 1 & 2")},
    28: {"A": ("#009999", "Color", "Sets", "1 to 11"), "B": ("#009999", "Color", "Sets", "12 to 22"), "C": ("#009999", "Color", "Sets", "23 to 33"), "D": ("#009999", "Color / L-Color", "Sets", "34 to 41 / 1 & 2")},
    29: {"A": ("#009999", "Color", "Ring", "1 to 11"), "B": ("#009999", "Color", "Ring", "12 to 22"), "C": ("#009999", "Color", "Ring", "23 to 27"), "D": ("#009999", "L-Color", "Ring", "1")},
    30: {"A": ("#92D050", "L - EU FR", "Sets", "1 to 9"), "B": ("#92D050", "", "", ""), "C": ("#92D050", "", "", ""), "D": ("#92D050", "", "", "")},
    31: {"A": ("#9999FF", "Collection", "132 to 141", ""), "B": ("#9999FF", "", "", ""), "C": ("#9999FF", "", "", ""), "D": ("#9999FF", "Sol Stands / SPO / Boxes", "", "")},
    32: {"A": ("#2F2FFF", "MD - US", "1 to 11", ""), "B": ("#2F2FFF", "MD - US", "12 to 22", ""), "C": ("#2F2FFF", "MD - US", "23 to 31", ""), "D": ("#FF0000", "MD - US", "New PD", "")},
    33: {"A": ("#9999FF", "Collection", "1 to 11", ""), "B": ("#9999FF", "Collection", "12 to 22", ""), "C": ("#9999FF", "Collection", "23 to 33", ""), "D": ("#9999FF", "Collection", "34 to 44", "")},
    34: {"A": ("#9999FF", "Collection", "45 to 55", ""), "B": ("#9999FF", "Collection", "56 to 66", ""), "C": ("#9999FF", "Collection", "67 to 77", ""), "D": ("#9999FF", "Collection", "78 to 88", "")},
    35: {"A": ("#9999FF", "Collection", "89 to 99", ""), "B": ("#9999FF", "Collection", "100 to 110", ""), "C": ("#9999FF", "Collection", "111 to 121", ""), "D": ("#9999FF", "Collection", "122 to 131", "")},
}



_df_cache = None
_filter_options_cache = {}
_range_layout_cache = None
_last_mtime = 0
_lock = Lock()

def clean_str(val) -> str:
    if pd.isna(val) or val is None:
        return ""
    s = str(val).strip()
    return "" if s in ["-", "nan", "None", "\t"] else s

def clean_numeric(series: pd.Series) -> pd.Series:
    """Fixes typos like 'O.25' (capital O instead of 0) or trailing dots like '0.10.'"""
    cleaned = (
        series.astype(str)
        .str.strip()
        .str.replace("O", "0", regex=False)
        .str.replace("o", "0", regex=False)
        .str.rstrip(".")
    )
    return pd.to_numeric(cleaned, errors="coerce").fillna(0.0)

def get_filter_options() -> dict:
    global _filter_options_cache
    if not _filter_options_cache:
        load_data()
    return _filter_options_cache

def _build_range_layout_from_df(df: pd.DataFrame) -> dict:
    """Builds the 35-shelf A/B/C/D layout summary from the DataFrame."""
    shelves = []
    valid_df = df[df[COL_SHELF] != ""]
    grouped = (
        valid_df.groupby([COL_SHELF, COL_SELF_LOCATION, COL_LOCATION])
        .agg(
            count=(COL_RFID, "size"),
            sublocation=(
                COL_SUBLOCATION,
                lambda s: ", ".join(sorted({str(x).strip() for x in s if str(x).strip()}))
            ),
        )
        .reset_index()
    )

    for shelf_no in range(1, 36):
        slots_meta = SHELF_LAYOUT_BLUEPRINT[shelf_no]
        slots_data = {}
        shelf_total_pcs = 0

        for slot_key in ["A", "B", "C", "D"]:
            color, market, category, tray_range = slots_meta[slot_key]
            sub = grouped[(grouped[COL_SHELF] == str(shelf_no)) & (grouped[COL_SELF_LOCATION] == slot_key)]
            trays = [
                {
                    "location": row[COL_LOCATION],
                    "count": int(row["count"]),
                    "sublocation": row["sublocation"],
                }
                for _, row in sub.iterrows()
                if row[COL_LOCATION]
            ]
            trays.sort(key=lambda x: x["location"])
            total_pcs = int(sub["count"].sum())
            shelf_total_pcs += total_pcs

            slots_data[slot_key] = {
                "slot": slot_key,
                "color": color,
                "market": market,
                "category": category,
                "tray_range": tray_range,
                "total_pcs": total_pcs,
                "trays": trays,
            }

        shelves.append({
            "shelf_no": shelf_no,
            "total_pcs": shelf_total_pcs,
            "slots": slots_data,
        })

    return {"shelves": shelves}


def load_data(force_reload: bool = False) -> pd.DataFrame:
    global _df_cache, _filter_options_cache, _range_layout_cache, _last_mtime

    with _lock:
        stat = os.stat(EXCEL_FILE) if os.path.exists(EXCEL_FILE) else None
        mtime = stat.st_mtime if stat else 0
        fsize = stat.st_size if stat else 0
        sig = f"{mtime}:{fsize}"

        if _df_cache is not None and not force_reload and _last_mtime == sig:
            return _df_cache

        # 1. Try loading from SQLite cache if Excel signature matches
        if not force_reload and os.path.exists(DB_FILE):
            try:
                with sqlite3.connect(DB_FILE) as conn:
                    meta = dict(conn.execute("SELECT key, value FROM meta").fetchall())
                    if meta.get("excel_sig") == sig:
                        df = pd.read_sql_query("SELECT * FROM items", conn)
                        _filter_options_cache = json.loads(meta["filter_options"])
                        _range_layout_cache = json.loads(meta["range_layout"])
                        _df_cache = df
                        _last_mtime = sig
                        print(f"[INFO] Loaded {len(df):,} items instantaneously from SQLite cache.")
                        return _df_cache
            except Exception as e:
                print(f"[WARNING] SQLite cache miss/corrupt ({e}), rebuilding from Excel...")

        # 2. Parse Excel and rebuild SQLite cache
        print(f"[INFO] Parsing Excel & rebuilding SQLite DB: {EXCEL_FILE}...")
        df = pd.read_excel(EXCEL_FILE, sheet_name=EXCEL_SHEET_NAME, skiprows=EXCEL_SKIP_ROWS)

        str_cols = [
            COL_RFID, COL_BAG_NO, COL_SO_NO, COL_CUSTOMER,
            COL_DESIGN_NO, COL_DESCRIPTION, COL_DIA_QLTY,
            COL_METAL_KT, COL_SET_CODE, COL_CENT_SZ,
            COL_SUBLOCATION, COL_LOCATION
        ]
        for col in str_cols:
            if col in df.columns:
                df[col] = df[col].apply(clean_str)

        df[COL_SHELF] = (
            pd.to_numeric(df[COL_SHELF], errors="coerce")
            .dropna()
            .astype(int)
            .astype(str)
            .reindex(df.index, fill_value="")
        )
        df[COL_SELF_LOCATION] = df[COL_SELF_LOCATION].apply(clean_str).str.upper()

        df[COL_RFID] = df[COL_RFID].astype(str).str.strip()
        df = df[df[COL_RFID] != ""].drop_duplicates(subset=[COL_RFID]).copy()

        df[COL_GROSS_WT] = clean_numeric(df[COL_GROSS_WT])
        df[COL_NET_WT] = clean_numeric(df[COL_NET_WT])
        df[COL_DIA_WT] = clean_numeric(df[COL_DIA_WT])
        df[COL_CENTER_WT] = clean_numeric(df[COL_CENTER_WT])

        # Compute total item count per LOCATION (0 if LOCATION is blank)
        loc_counts = df.groupby(COL_LOCATION)[COL_RFID].transform("count")
        df["location_count"] = loc_counts.where(df[COL_LOCATION] != "", 0).astype(int)

        print("[INFO] Tagging image source availability for designs...")
        df["image_source"] = df[COL_DESIGN_NO].apply(get_image_source_for_style)

        def get_uniques(col_name):
            if col_name not in df.columns:
                return []
            return sorted([x for x in df[col_name].unique() if x])

        _filter_options_cache = {
            "dropdowns": {
                "bag_no": get_uniques(COL_BAG_NO),
                "so_no": get_uniques(COL_SO_NO),
                "customer": get_uniques(COL_CUSTOMER),
                "design_no": get_uniques(COL_DESIGN_NO),
                "description": get_uniques(COL_DESCRIPTION),
                "dia_qlty": get_uniques(COL_DIA_QLTY),
                "metal_kt": get_uniques(COL_METAL_KT),
                "location": get_uniques(COL_LOCATION),
                "sublocation": get_uniques(COL_SUBLOCATION),
                "shelf": sorted(get_uniques(COL_SHELF), key=lambda x: int(x) if x.isdigit() else 999),
                "self_location": get_uniques(COL_SELF_LOCATION),
                "rfid": get_uniques(COL_RFID),
                "set_code": get_uniques(COL_SET_CODE),
                "cent_sz": get_uniques(COL_CENT_SZ),
            },
            "ranges": {
                "min_gross_wt": float(df[COL_GROSS_WT].min()),
                "max_gross_wt": float(df[COL_GROSS_WT].max()),
                "min_net_wt": float(df[COL_NET_WT].min()),
                "max_net_wt": float(df[COL_NET_WT].max()),
                "min_dia_wt": float(df[COL_DIA_WT].min()),
                "max_dia_wt": float(df[COL_DIA_WT].max()),
                "min_center_wt": float(df[COL_CENTER_WT].min()),
                "max_center_wt": float(df[COL_CENTER_WT].max()),
            }
        }
        _range_layout_cache = _build_range_layout_from_df(df)

        # Save everything to SQLite
        with sqlite3.connect(DB_FILE) as conn:
            df.to_sql("items", conn, if_exists="replace", index=False)

            indexed_cols = [
                COL_BAG_NO, COL_SO_NO, COL_CUSTOMER, COL_DESIGN_NO,
                COL_DESCRIPTION, COL_DIA_QLTY, COL_METAL_KT, COL_LOCATION,
                COL_SUBLOCATION, COL_SHELF, COL_SELF_LOCATION, COL_RFID,
                COL_SET_CODE, COL_CENT_SZ, "image_source",
                COL_GROSS_WT, COL_NET_WT, COL_DIA_WT, COL_CENTER_WT
            ]
            for idx, col_name in enumerate(indexed_cols):
                if col_name in df.columns:
                    conn.execute(f'CREATE INDEX IF NOT EXISTS idx_items_{idx} ON items ("{col_name}")')
            conn.commit()

        _df_cache = df
        _last_mtime = sig
        print(f"[INFO] Engine ready & SQLite DB updated: {len(df):,} items.")

    return _df_cache


def get_range_layout_matrix() -> dict:
    global _range_layout_cache
    if _range_layout_cache is None:
        load_data()
    return _range_layout_cache