/**
 * Trilingual UI Dictionary for Shaggar Institute of Technology (SIT) — AegisLab
 * Supports English (EN), Afaan Oromoo (OM), and Amharic (AM) cleanly across key UI labels.
 */

const LANG_STORAGE_KEY = 'aegislab_lang_v1';

export const SUPPORTED_LANGUAGES = [
  { code: 'EN', shortLabel: 'EN', nativeLabel: 'English', stampTitle: 'SIT Library' },
  { code: 'OM', shortLabel: 'OM', nativeLabel: 'Afaan Oromoo', stampTitle: 'Mana Kitaabaa SIT' },
  { code: 'AM', shortLabel: 'AM', nativeLabel: 'አማርኛ', stampTitle: 'የኤስ አይ ቲ ቤተ መጻሕፍት' },
];

export const UI_COPY = {
  EN: {
    langCode: 'EN',
    stampTitle: 'SIT Library',
    zoneLabel: 'Digital Library',
    tabWorkstations: 'Workstations',
    tabAdvisor: 'Booking Advisor',
    tabAnalytics: 'Analytics',
    tabAdmin: 'Admin & Audit Log',
    policyBtn: 'Policy',
    signOut: 'SIGN OUT',
    signIn: 'SIGN IN',
    guestView: 'Guest View',
    availableLabel: 'Available Workstations',
    liveDemandLabel: 'Live Demand Level',
    operatingHoursLabel: 'Operating Hours',
    sessionPolicyLabel: 'Max Session · Grace',
    dynamicDemandSub: 'Based on student activity (live occupancy)',
    openNow: 'Open now · Weekdays & Weekends',
    closedNow: 'Closed window',
    noUpsShort: 'No UPS Backup — Save your work frequently',
    conductStripTitle: 'Lab Conduct & Power:',
    conductQuiet: 'Quiet Environment',
    conductNoSoftware: 'No Unauthorized Software',
    conductNoUps: 'No UPS Backup',
    myBookingTitle: 'My Active Booking',
    checkInBtn: 'Check In',
    cancelBtn: 'Cancel Booking',
    searchPlaceholder: 'Search PC ID or occupant ID...',
    filterAll: 'All',
    filterAvailable: 'Available',
    filterReserved: 'Reserved',
    filterInUse: 'In Use',
    filterMaintenance: 'Maintenance',
    clearFilters: 'Clear Filters',
    guestHeading: 'Guest Access Guidance — SIT Library',
    policyFooterBtn: 'Approved Policy & About AegisLab',
    demandLow: 'Low',
    demandModerate: 'Moderate',
    demandHigh: 'High',
    demandPeak: 'Peak Congestion',
  },
  OM: {
    langCode: 'OM',
    stampTitle: 'Mana Kitaabaa SIT',
    zoneLabel: 'Mana Kitaabaa Dijitaalaa',
    tabWorkstations: 'Kompiitaroota',
    tabAdvisor: 'Gorsaa Qabiinsaa',
    tabAnalytics: 'Xiinxala (Analytics)',
    tabAdmin: 'Bulchiinsaafi Galmee',
    policyBtn: 'Seera',
    signOut: 'BAHI',
    signIn: 'SEENI',
    guestView: 'Keessummaa',
    availableLabel: 'Kompiitaroota Jiran',
    liveDemandLabel: 'Sadarkaa Fedhii Yeroo Ammaa',
    operatingHoursLabel: 'Sa’aatii Hojii',
    sessionPolicyLabel: 'Yeroo Guddaa · Eegumsaa',
    dynamicDemandSub: 'Sochii barattootaa irratti hundaa’a',
    openNow: 'Amma banaa · Guyyaa hundaa',
    closedNow: 'Yeroo cufaa',
    noUpsShort: 'UPS Hin Qabu — Hojii keessan yeroo yeroon olkaa’aa',
    conductStripTitle: 'Seera Mana Kitaabaa:',
    conductQuiet: 'Callisa Eegaa',
    conductNoSoftware: 'Sooftiweerii Eeyyama Hin Qabne Hin Fe’inaa',
    conductNoUps: 'UPS Hin Qabu',
    myBookingTitle: 'Qabiinsa Koo',
    checkInBtn: 'Mirkaneessi (Check In)',
    cancelBtn: 'Haqi',
    searchPlaceholder: 'PC ID ykn ID barataa barbaadi...',
    filterAll: 'Hunda',
    filterAvailable: 'Kan Jiru',
    filterReserved: 'Kan Qabame',
    filterInUse: 'Hojii Irra',
    filterMaintenance: 'Suphaa Irra',
    clearFilters: 'Calaltuu Haqi',
    guestHeading: 'Qajeelfama Keessummaa — Mana Kitaabaa SIT',
    policyFooterBtn: 'Seera Mirkanaa’e fi Waa’ee AegisLab',
    demandLow: 'Gadi Aanaa',
    demandModerate: 'Giddu-galeessa',
    demandHigh: 'Ol Aanaa',
    demandPeak: 'Baa’yina Olaanaa',
  },
  AM: {
    langCode: 'AM',
    stampTitle: 'የኤስ አይ ቲ ቤተ መጻሕፍት',
    zoneLabel: 'ዲጂታል ቤተ መጻሕፍት',
    tabWorkstations: 'ኮምፒውተሮች',
    tabAdvisor: 'የቦታ ማስያዝ አማካሪ',
    tabAnalytics: 'ትንታኔ (Analytics)',
    tabAdmin: 'አስተዳደር እና መዝገብ',
    policyBtn: 'መመሪያ',
    signOut: 'ውጣ',
    signIn: 'ግባ',
    guestView: 'እንግዳ',
    availableLabel: 'ክፍት ኮምፒውተሮች',
    liveDemandLabel: 'የአሁኑ የተጠቃሚነት ደረጃ',
    operatingHoursLabel: 'የሥራ ሰዓት',
    sessionPolicyLabel: 'ከፍተኛ ጊዜ · የማቆያ ጊዜ',
    dynamicDemandSub: 'በተማሪዎች እንቅስቃሴ ላይ የተመሠረተ',
    openNow: 'አሁን ክፍት · ዘወትር',
    closedNow: 'ዝግ ሰዓት',
    noUpsShort: 'UPS የለም — ሥራዎን በተደጋጋሚ ያስቀምጡ',
    conductStripTitle: 'የቤተ መጻሕፍት ሕጎች:',
    conductQuiet: 'ጸጥታ ይጠብቁ',
    conductNoSoftware: 'ያልተፈቀደ ሶፍትዌር አይጫኑ',
    conductNoUps: 'UPS የለም',
    myBookingTitle: 'የእኔ ንቁ ቦታ ማስያዝ',
    checkInBtn: 'ተረጋግጦ ግባ (Check In)',
    cancelBtn: 'ሰርዝ',
    searchPlaceholder: 'PC ID ወይም መታወቂያ ፈልግ...',
    filterAll: 'ሁሉም',
    filterAvailable: 'ክፍት',
    filterReserved: 'የተያዘ',
    filterInUse: 'በአገልግሎት ላይ',
    filterMaintenance: 'ጥገና ላይ',
    clearFilters: 'ማጣሪያ አጽዳ',
    guestHeading: 'የእንግዳ መመሪያ — የኤስ አይ ቲ ቤተ መጻሕፍት',
    policyFooterBtn: 'የጸደቀ መመሪያ እና ስለ AegisLab',
    demandLow: 'ዝቅተኛ',
    demandModerate: 'መካከለኛ',
    demandHigh: 'ከፍተኛ',
    demandPeak: 'ከፍተኛ ጭንቅንቅ',
  },
};

export function readSavedLanguage() {
  try {
    const val = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (val && UI_COPY[val]) return val;
    return 'EN';
  } catch {
    return 'EN';
  }
}

export function saveLanguage(code) {
  try {
    if (UI_COPY[code]) {
      window.localStorage.setItem(LANG_STORAGE_KEY, code);
    }
  } catch {
    // Ignore storage unavailability
  }
}

export function getUiCopy(code) {
  return UI_COPY[code] || UI_COPY.EN;
}

export function getDemandLabelLocalized(demandId, copy) {
  if (demandId === 'PEAK') return copy.demandPeak;
  if (demandId === 'HIGH') return copy.demandHigh;
  if (demandId === 'MODERATE') return copy.demandModerate;
  return copy.demandLow;
}
