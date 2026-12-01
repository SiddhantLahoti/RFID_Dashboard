import math
import pandas as pd
from typing import Optional, List
from config import (
    COL_RFID, COL_BAG_NO, COL_SO_NO, COL_CUSTOMER, COL_DESIGN_NO,
    COL_DESCRIPTION, COL_DIA_QLTY, COL_METAL_KT,
    COL_GROSS_WT, COL_NET_WT, COL_DIA_WT, COL_CENTER_WT,
    COL_SET_CODE, COL_CENT_SZ, COL_SUBLOCATION, COL_LOCATION , COL_SHELF , COL_SELF_LOCATION
)

def apply_filters_and_paginate(
    df: pd.DataFrame,
    search_query: Optional[str] = None,
    image_source: Optional[str] = None,
    # Multi-Dropdown Filters
    bag_no: Optional[List[str]] = None,
    so_no: Optional[List[str]] = None,
    customer: Optional[List[str]] = None,
    design_no: Optional[List[str]] = None,
    description: Optional[List[str]] = None,
    dia_qlty: Optional[List[str]] = None,
    metal_kt: Optional[List[str]] = None,
    location: Optional[List[str]] = None,
    sublocation: Optional[List[str]] = None,
    shelf: Optional[List[str]] = None,
    self_location: Optional[List[str]] = None,
    rfid: Optional[List[str]] = None,
    set_code: Optional[List[str]] = None,
    cent_sz: Optional[List[str]] = None,
    # Min-Max Range Filters (Col K to Col P)
    min_gross_wt: Optional[float] = None,
    max_gross_wt: Optional[float] = None,
    min_net_wt: Optional[float] = None,
    max_net_wt: Optional[float] = None,
    min_dia_wt: Optional[float] = None,
    max_dia_wt: Optional[float] = None,
    min_center_wt: Optional[float] = None,
    max_center_wt: Optional[float] = None,
    # Pagination
    page: int = 1,
    page_size: int = 24
) -> dict:
    filtered_df = df

    # 1. Global Keyword Search
    if search_query and search_query.strip():
        q = search_query.strip().lower()
        mask = (
            filtered_df[COL_DESIGN_NO].str.lower().str.contains(q, na=False) |
            filtered_df[COL_BAG_NO].str.lower().str.contains(q, na=False) |
            filtered_df[COL_SO_NO].str.lower().str.contains(q, na=False) |
            filtered_df[COL_CUSTOMER].str.lower().str.contains(q, na=False) |
            filtered_df[COL_DESCRIPTION].str.lower().str.contains(q, na=False) |
            filtered_df[COL_LOCATION].str.lower().str.contains(q, na=False) |
            filtered_df[COL_SUBLOCATION].str.lower().str.contains(q, na=False) |
            filtered_df[COL_RFID].str.lower().str.contains(q, na=False)
        )
        filtered_df = filtered_df[mask]

    # 2. Multi-Select Dropdowns
    if bag_no:
        filtered_df = filtered_df[filtered_df[COL_BAG_NO].isin(bag_no)]
    if so_no:
        filtered_df = filtered_df[filtered_df[COL_SO_NO].isin(so_no)]
    if customer:
        filtered_df = filtered_df[filtered_df[COL_CUSTOMER].isin(customer)]
    if design_no:
        filtered_df = filtered_df[filtered_df[COL_DESIGN_NO].isin(design_no)]
    if description:
        filtered_df = filtered_df[filtered_df[COL_DESCRIPTION].isin(description)]
    if dia_qlty:
        filtered_df = filtered_df[filtered_df[COL_DIA_QLTY].isin(dia_qlty)]
    if metal_kt:
        filtered_df = filtered_df[filtered_df[COL_METAL_KT].isin(metal_kt)]
    if location:
        filtered_df = filtered_df[filtered_df[COL_LOCATION].isin(location)]
    if sublocation:
        filtered_df = filtered_df[filtered_df[COL_SUBLOCATION].isin(sublocation)]
    if rfid:
        filtered_df = filtered_df[filtered_df[COL_RFID].isin(rfid)]
    if set_code:
        filtered_df = filtered_df[filtered_df[COL_SET_CODE].isin(set_code)]
    if cent_sz:
        filtered_df = filtered_df[filtered_df[COL_CENT_SZ].isin(cent_sz)]
    if shelf:
        filtered_df = filtered_df[filtered_df[COL_SHELF].isin(shelf)]
    if self_location:
        filtered_df = filtered_df[filtered_df[COL_SELF_LOCATION].isin(self_location)]
        
    # 3. Min-Max Range Filters
    if min_gross_wt is not None:
        filtered_df = filtered_df[filtered_df[COL_GROSS_WT] >= min_gross_wt]
    if max_gross_wt is not None:
        filtered_df = filtered_df[filtered_df[COL_GROSS_WT] <= max_gross_wt]

    if min_net_wt is not None:
        filtered_df = filtered_df[filtered_df[COL_NET_WT] >= min_net_wt]
    if max_net_wt is not None:
        filtered_df = filtered_df[filtered_df[COL_NET_WT] <= max_net_wt]

    if min_dia_wt is not None:
        filtered_df = filtered_df[filtered_df[COL_DIA_WT] >= min_dia_wt]
    if max_dia_wt is not None:
        filtered_df = filtered_df[filtered_df[COL_DIA_WT] <= max_dia_wt]

    if min_center_wt is not None:
        filtered_df = filtered_df[filtered_df[COL_CENTER_WT] >= min_center_wt]
    if max_center_wt is not None:
        filtered_df = filtered_df[filtered_df[COL_CENTER_WT] <= max_center_wt]

    # 4. Image Source Filter ('primary', 'secondary', 'none')
    if image_source in ["primary", "secondary", "none"]:
        filtered_df = filtered_df[filtered_df["image_source"] == image_source]

    # 5. Sort by Location (pushing blank locations to the bottom)
    filtered_df = filtered_df.assign(
        _loc_empty=(filtered_df[COL_LOCATION] == "")
    ).sort_values(
        by=["_loc_empty", COL_LOCATION, COL_DESIGN_NO],
        ascending=[True, True, True]
    ).drop(columns=["_loc_empty"])

    # 6. Pagination
    total_items = len(filtered_df)
    total_pages = math.ceil(total_items / page_size) if total_items > 0 else 1
    page = max(1, min(page, total_pages))

    start_idx = (page - 1) * page_size
    end_idx = start_idx + page_size
    page_items = filtered_df.iloc[start_idx:end_idx].copy()

    # 7. Cascading options: filter by all OTHER active dropdowns so OR multi-select works
    base_df = df
    if search_query and search_query.strip():
        q = search_query.strip().lower()
        base_df = base_df[
            base_df[COL_DESIGN_NO].str.lower().str.contains(q, na=False) |
            base_df[COL_BAG_NO].str.lower().str.contains(q, na=False) |
            base_df[COL_SO_NO].str.lower().str.contains(q, na=False) |
            base_df[COL_CUSTOMER].str.lower().str.contains(q, na=False) |
            base_df[COL_DESCRIPTION].str.lower().str.contains(q, na=False) |
            base_df[COL_LOCATION].str.lower().str.contains(q, na=False) |
            base_df[COL_SUBLOCATION].str.lower().str.contains(q, na=False) |
            base_df[COL_RFID].str.lower().str.contains(q, na=False)
        ]
    if min_gross_wt is not None: base_df = base_df[base_df[COL_GROSS_WT] >= min_gross_wt]
    if max_gross_wt is not None: base_df = base_df[base_df[COL_GROSS_WT] <= max_gross_wt]
    if min_net_wt is not None:   base_df = base_df[base_df[COL_NET_WT] >= min_net_wt]
    if max_net_wt is not None:   base_df = base_df[base_df[COL_NET_WT] <= max_net_wt]
    if min_dia_wt is not None:   base_df = base_df[base_df[COL_DIA_WT] >= min_dia_wt]
    if max_dia_wt is not None:   base_df = base_df[base_df[COL_DIA_WT] <= max_dia_wt]
    if min_center_wt is not None: base_df = base_df[base_df[COL_CENTER_WT] >= min_center_wt]
    if max_center_wt is not None: base_df = base_df[base_df[COL_CENTER_WT] <= max_center_wt]
    if image_source in ["primary", "secondary", "none"]:
        base_df = base_df[base_df["image_source"] == image_source]

    dropdown_specs = [
        ("bag_no", COL_BAG_NO, bag_no),
        ("so_no", COL_SO_NO, so_no),
        ("customer", COL_CUSTOMER, customer),
        ("design_no", COL_DESIGN_NO, design_no),
        ("description", COL_DESCRIPTION, description),
        ("dia_qlty", COL_DIA_QLTY, dia_qlty),
        ("metal_kt", COL_METAL_KT, metal_kt),
        ("location", COL_LOCATION, location),
        ("sublocation", COL_SUBLOCATION, sublocation),
        ("shelf", COL_SHELF, shelf),
        ("self_location", COL_SELF_LOCATION, self_location),
        ("rfid", COL_RFID, rfid),
        ("set_code", COL_SET_CODE, set_code),
        ("cent_sz", COL_CENT_SZ, cent_sz),
    ]

    dynamic_options = {}
    for target_key, target_col, _ in dropdown_specs:
        sub = base_df
        for other_key, other_col, other_vals in dropdown_specs:
            if other_key != target_key and other_vals:
                sub = sub[sub[other_col].isin(other_vals)]
        vals = [str(x) for x in sub[target_col].dropna().unique() if str(x).strip()]
        if target_key == "shelf":
            vals = sorted(vals, key=lambda x: int(x) if x.isdigit() else 999)
        else:
            vals = sorted(vals)
        dynamic_options[target_key] = vals

    return {
        "page": page,
        "page_size": page_size,
        "total_items": total_items,
        "total_pages": total_pages,
        "items": page_items.fillna("").to_dict(orient="records"),
        "available_options": dynamic_options
    }
    
    
    
    