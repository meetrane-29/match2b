# File formats

Match2B reads CSV, Excel (`.xlsx`, `.xls`) and the GSTR-2B JSON. For CSV and Excel it doesn't need a fixed layout: it looks for the header row and picks columns by name.

## How a sheet is read

1. **Choose the sheet.** A sheet named `B2B` wins. Otherwise the first sheet whose name contains `B2B` but not `B2BA` or `CDN`. Otherwise the first sheet.
2. **Find the header row.** The first row (within the first 30) with a cell mentioning `GSTIN`, `ctin` or `GST no`.
3. **Join two-row headers.** If the next row has no GSTINs but looks like sub-headers (`Invoice number`, `Integrated Tax`…), each column's name becomes `group + sub-header`, for example `Invoice details Invoice number`. This is how the portal's GSTR-2B Excel is laid out.
4. **Pick columns** with the rules below.
5. **Read rows.** A row is kept when it has a GSTIN-shaped value and an invoice number. Totals, blank lines and notes are skipped and counted.

## Column rules

| Field | Matches headers like | Notes |
|---|---|---|
| GSTIN | `GSTIN`, `GSTIN of supplier`, `Party GSTIN/UIN`, `ctin`, `GST No` | upper-cased, spaces removed |
| Supplier | `Trade/Legal name`, `Supplier`, `Supplier name`, `Party name`, `Particulars`, `Vendor`, `Name` | optional |
| Invoice | `Invoice number`, `invoice_no`, `Inv No`, `Bill No`, `Supplier Invoice No.`, `Document number`, `Ref No` | headers with *date*, *type* or *value* are skipped |
| Date | `Invoice date`, `Bill date`, `Date` | filing, IRN and generation dates are skipped |
| Tax | `Tax`, `Total tax`, `Tax amount`, `ITC`, `Total GST` | if none, the sum of the next four |
| | `Integrated tax`/`IGST` + `Central tax`/`CGST` + `State/UT tax`/`SGST`/`UTGST` + `Cess` | *taxable value*, *invoice value*, *rate* and *availability* columns are never treated as tax |

Dates may be `04-11-2026`, `04/11/26`, `2026-11-04`, `4-Nov-2026`, `04 November 2026` or Excel date serials. Amounts may include `₹`, `Rs.`, commas and brackets for negatives.

## Canonical CSV

When in doubt, export this:

```csv
gstin,supplier,invoice_no,date,tax
24AAFCB4821K1ZS,Balaji Steel Traders,INV/0042,04-11-2026,1800.00
```

See [`examples/books.csv`](../examples/books.csv) and [`examples/gstr2b.csv`](../examples/gstr2b.csv).

## GSTR-2B JSON

Read from `data.docdata.b2b[]`:

```json
{ "data": { "gstin": "…", "rtnprd": "112026", "docdata": { "b2b": [
  { "ctin": "24AAFCB4821K1ZS", "trdnm": "BALAJI STEEL TRADERS",
    "inv": [ { "inum": "INV/0042", "dt": "04-11-2026", "igst": 0, "cgst": 900, "sgst": 900, "cess": 0 } ] }
] } } }
```

Amendments (`b2ba`) and credit/debit notes (`cdnr`) are not read yet. A fictional sample is in [`examples/gstr2b-portal-sample.json`](../examples/gstr2b-portal-sample.json).

## Known layouts

| Source | Status |
|---|---|
| GSTR-2B Excel from the GST portal (B2B sheet) | Supported |
| GSTR-2B JSON from the GST portal | Supported |
| Tally-style purchase register export | Supported |
| Any CSV with the columns above | Supported |
| Busy, Marg, Zoho Books, Vyapar exports | Likely; please [confirm or report](https://github.com/meetrane-29/match2b/issues/new?template=file-format.yml) |
