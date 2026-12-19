export const MODAL_WIDTHS = {
  SMALL: 480,
  MEDIUM: 720,
  LARGE: 1000,
  XLARGE: 1200,
};

export const DATE_FORMAT = 'DD-MMM-YYYY';

/**
 * A date picker's `format`: shown as DATE_FORMAT, and typed in any of these (an antd picker parses typed text with
 * every format of the list, strictly, and displays the first). Day before month, as written in India.
 */
export const DATE_INPUT_FORMATS = [DATE_FORMAT, 'YYYY-MM-DD', 'DD/MM/YYYY', 'DD-MM-YYYY'];
export const DATE_TIME_FORMAT = 'DD-MMM-YYYY HH:mm';

export const FORM_GUTTER = {
  standard: [24, 16],
  compact: [16, 12],
  tight: [8, 8],
};

export const FORM_COL_SPANS = {
  full: { xs: 24 },
  half: { xs: 24, md: 12 },
  third: { xs: 24, sm: 12, md: 8 },
  quarter: { xs: 24, sm: 12, md: 6 },
};
