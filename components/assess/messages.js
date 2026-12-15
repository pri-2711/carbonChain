// English texts for the workbook checks. They are translated where shown.
export const FILE_ERRORS = {
  too_large: "The file is too large. The limit is 5 MB.",
  not_xlsx: "This is not an Excel (.xlsx) workbook.",
  unreadable: "The workbook could not be read.",
  no_sheet: "The workbook needs a sheet named Households.",
  missing_columns: "The Households sheet must have a household_id column in its first row.",
  unknown_columns: "The Households sheet has columns that are not recognised: {columns}",
  repeated_columns: "A column appears more than once.",
  too_many_rows: "Upload at most 5000 households at a time.",
  no_rows: "The Households sheet has no rows below the column names.",
};

export const ROW_ERRORS = {
  missing_value: "A required value is missing",
  invalid_value: "The value is not valid (use a number without units or commas)",
  negative_value: "Negative values are not allowed.",
  duplicate_household: "This household_id was already used on line {first}, so this row is left out",
  no_data: "No usage values in this row",
  no_consumption: "No consumption entered, only solar or trees",
  incomplete_estimate: "Enter the quantity, because it could not be estimated from the money spent",
};
