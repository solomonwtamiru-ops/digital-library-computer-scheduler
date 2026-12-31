/**
 * Ethiopian Calendar & 6-Hour Dual-Clock Formatting Utilities for AegisLab.
 * Displays both International (Gregorian / 12h) and Ethiopian (E.C. / Eth.) labels.
 */

export const ETHIOPIAN_MONTHS = [
  'Meskerem',
  'Tikimt',
  'Hidar',
  'Tahsas',
  'Tir',
  'Yekatit',
  'Megabit',
  'Miazia',
  'Ginbot',
  'Sene',
  'Hamle',
  'Nehase',
  'Pagume',
];

const JD_EPOCH_OFFSET_AMETE_MIHRET = 1723856;

function gregorianToJdn(year, month, day) {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

function jdnToEthiopian(jdn) {
  const r = (jdn - JD_EPOCH_OFFSET_AMETE_MIHRET) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  const year =
    4 * Math.floor((jdn - JD_EPOCH_OFFSET_AMETE_MIHRET) / 1461) +
    Math.floor(r / 365) -
    Math.floor(r / 1460);
  const month = Math.floor(n / 30) + 1;
  const day = (n % 30) + 1;
  return { year, month, day };
}

/**
 * Converts any JS Date into Ethiopian month + day (e.g., Dec 27, 2026 -> "Tahsas 18").
 */
export function formatEthiopianDate(date) {
  const d = date instanceof Date ? date : new Date(date);
  const jdn = gregorianToJdn(d.getFullYear(), d.getMonth() + 1, d.getDate());
  const eth = jdnToEthiopian(jdn);
  const monthName = ETHIOPIAN_MONTHS[eth.month - 1] || ETHIOPIAN_MONTHS[0];
  return `${monthName} ${eth.day}`;
}

/**
 * Converts a 24-hour clock integer (0..23) to Ethiopian clock format:
 * - 6:00 AM – 11:00 AM  -> `${ethHour}:00 morning (Eth.)`
 * - 12:00 PM – 5:00 PM  -> `${ethHour}:00 afternoon (Eth.)`
 * - 6:00 PM – 11:00 PM  -> `${ethHour}:00 evening (Eth.)`
 * - 12:00 AM – 5:00 AM  -> `${ethHour}:00 night (Eth.)`
 */
export function formatEthiopianTime(hour24) {
  const h = ((Number(hour24) % 24) + 24) % 24;
  const ethHour = (((h - 6) % 12) + 12) % 12 || 12;

  let period = 'morning';
  if (h >= 6 && h <= 11) {
    period = 'morning';
  } else if (h >= 12 && h <= 17) {
    period = 'afternoon';
  } else if (h >= 18 && h <= 23) {
    period = 'evening';
  } else {
    period = 'night';
  }

  return `${ethHour}:00 ${period} (Eth.)`;
}

/**
 * Formats a 24-hour clock integer (0..23) to International 12-hour label (e.g., "9:00 AM").
 */
export function formatInternationalHour(hour24) {
  const h = ((Number(hour24) % 24) + 24) % 24;
  const period = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 || 12;
  return `${h12}:00 ${period}`;
}

/**
 * Generates an array of local date entries for the horizontal date strip.
 */
export function buildDateStripDays(referenceMs, count = 10) {
  const base = new Date(referenceMs);
  base.setHours(0, 0, 0, 0);

  return Array.from({ length: count }, (_, idx) => {
    const d = new Date(base);
    d.setDate(base.getDate() + idx);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate(),
    ).padStart(2, '0')}`;
    const weekday =
      idx === 0
        ? 'Today'
        : d.toLocaleDateString('en-US', { weekday: 'short' });
    const gregorian = d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
    const ethiopian = formatEthiopianDate(d);

    return {
      key,
      date: d,
      weekday,
      gregorian,
      ethiopian,
      isToday: idx === 0,
    };
  });
}

/**
 * Builds the 21 hourly operating slots for a given operating day (9:00 AM – 06:00 AM next day).
 * Hours 9..23 sit on `dayDate`; hours 0..5 sit on `dayDate + 1`.
 */
export function buildOperatingDaySlots(dayDate) {
  const hourSequence = [
    9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5,
  ];

  return hourSequence.map((hour24, index) => {
    const slotStart = new Date(dayDate);
    slotStart.setSeconds(0, 0);
    if (hour24 < 6) {
      slotStart.setDate(slotStart.getDate() + 1);
    }
    slotStart.setHours(hour24, 0, 0, 0);
    const startMs = slotStart.getTime();
    const endMs = startMs + 60 * 60 * 1000;

    return {
      index,
      hour24,
      startMs,
      endMs,
      intlLabel: formatInternationalHour(hour24),
      ethLabel: formatEthiopianTime(hour24),
      isNextDay: hour24 < 6,
    };
  });
}
