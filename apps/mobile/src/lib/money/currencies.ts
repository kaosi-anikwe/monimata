// SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The currencies a plan can use: every ISO 4217 currency in use (ADR 0006).
 * The API keeps the same codes in app/core/currencies.py, and a test there
 * checks the two lists match.
 *
 * Amounts are milliunits whatever the currency; `decimals` only decides how
 * an amount is shown and typed.
 */

export type Currency = {
  code: string;
  name: string;
  /** Digits after the point: 2 for naira, 0 for yen, 3 for dinar. */
  decimals: 0 | 2 | 3;
  /** Shown before the amount; the code when the currency has none of its own. */
  symbol: string;
  /** The country (or EU) whose flag stands for it. */
  region: string;
};

export const DEFAULT_CURRENCY = "NGN";

// code, name, decimals, symbol (blank: use the code), region (blank: the
// code's first two letters).
const TABLE: [string, string, 0 | 2 | 3, string?, string?][] = [
  ["AED", "UAE Dirham", 2, "AED"],
  ["AFN", "Afghan Afghani", 2, "؋"],
  ["ALL", "Albanian Lek", 2, "L"],
  ["AMD", "Armenian Dram", 2, "֏"],
  ["AOA", "Angolan Kwanza", 2, "Kz"],
  ["ARS", "Argentine Peso", 2, "AR$"],
  ["AUD", "Australian Dollar", 2, "A$"],
  ["AWG", "Aruban Florin", 2, "Afl."],
  ["AZN", "Azerbaijani Manat", 2, "₼"],
  ["BAM", "Bosnia-Herzegovina Mark", 2, "KM"],
  ["BBD", "Barbadian Dollar", 2, "Bds$"],
  ["BDT", "Bangladeshi Taka", 2, "৳"],
  ["BHD", "Bahraini Dinar", 3, "BHD"],
  ["BIF", "Burundian Franc", 0, "FBu"],
  ["BMD", "Bermudan Dollar", 2, "BD$"],
  ["BND", "Brunei Dollar", 2, "B$"],
  ["BOB", "Bolivian Boliviano", 2, "Bs"],
  ["BRL", "Brazilian Real", 2, "R$"],
  ["BSD", "Bahamian Dollar", 2, "B$"],
  ["BTN", "Bhutanese Ngultrum", 2, "Nu."],
  ["BWP", "Botswanan Pula", 2, "P"],
  ["BYN", "Belarusian Ruble", 2, "Br"],
  ["BZD", "Belize Dollar", 2, "BZ$"],
  ["CAD", "Canadian Dollar", 2, "CA$"],
  ["CDF", "Congolese Franc", 2, "FC"],
  ["CHF", "Swiss Franc", 2, "CHF"],
  ["CLP", "Chilean Peso", 0, "CLP$"],
  ["CNY", "Chinese Yuan", 2, "CN¥"],
  ["COP", "Colombian Peso", 2, "COL$"],
  ["CRC", "Costa Rican Colón", 2, "₡"],
  ["CUP", "Cuban Peso", 2, "CUP"],
  ["CVE", "Cape Verdean Escudo", 2, "Esc"],
  ["CZK", "Czech Koruna", 2, "Kč"],
  ["DJF", "Djiboutian Franc", 0, "Fdj"],
  ["DKK", "Danish Krone", 2, "kr"],
  ["DOP", "Dominican Peso", 2, "RD$"],
  ["DZD", "Algerian Dinar", 2, "DA"],
  ["EGP", "Egyptian Pound", 2, "E£"],
  ["ERN", "Eritrean Nakfa", 2, "Nfk"],
  ["ETB", "Ethiopian Birr", 2, "Br"],
  ["EUR", "Euro", 2, "€", "EU"],
  ["FJD", "Fijian Dollar", 2, "FJ$"],
  ["FKP", "Falkland Islands Pound", 2, "FK£"],
  ["GBP", "British Pound", 2, "£"],
  ["GEL", "Georgian Lari", 2, "₾"],
  ["GHS", "Ghanaian Cedi", 2, "GH₵"],
  ["GIP", "Gibraltar Pound", 2, "£"],
  ["GMD", "Gambian Dalasi", 2, "D"],
  ["GNF", "Guinean Franc", 0, "FG"],
  ["GTQ", "Guatemalan Quetzal", 2, "Q"],
  ["GYD", "Guyanaese Dollar", 2, "G$"],
  ["HKD", "Hong Kong Dollar", 2, "HK$"],
  ["HNL", "Honduran Lempira", 2, "L"],
  ["HTG", "Haitian Gourde", 2, "G"],
  ["HUF", "Hungarian Forint", 2, "Ft"],
  ["IDR", "Indonesian Rupiah", 2, "Rp"],
  ["ILS", "Israeli New Shekel", 2, "₪"],
  ["INR", "Indian Rupee", 2, "₹"],
  ["IQD", "Iraqi Dinar", 3, "IQD"],
  ["IRR", "Iranian Rial", 2, "IRR"],
  ["ISK", "Icelandic Króna", 0, "kr"],
  ["JMD", "Jamaican Dollar", 2, "J$"],
  ["JOD", "Jordanian Dinar", 3, "JOD"],
  ["JPY", "Japanese Yen", 0, "¥"],
  ["KES", "Kenyan Shilling", 2, "KSh"],
  ["KGS", "Kyrgystani Som", 2, "som"],
  ["KHR", "Cambodian Riel", 2, "៛"],
  ["KMF", "Comorian Franc", 0, "CF"],
  ["KPW", "North Korean Won", 2, "₩", "KP"],
  ["KRW", "South Korean Won", 0, "₩"],
  ["KWD", "Kuwaiti Dinar", 3, "KWD"],
  ["KYD", "Cayman Islands Dollar", 2, "CI$"],
  ["KZT", "Kazakhstani Tenge", 2, "₸"],
  ["LAK", "Laotian Kip", 2, "₭"],
  ["LBP", "Lebanese Pound", 2, "LBP"],
  ["LKR", "Sri Lankan Rupee", 2, "Rs"],
  ["LRD", "Liberian Dollar", 2, "L$"],
  ["LSL", "Lesotho Loti", 2, "L"],
  ["LYD", "Libyan Dinar", 3, "LD"],
  ["MAD", "Moroccan Dirham", 2, "MAD"],
  ["MDL", "Moldovan Leu", 2, "L"],
  ["MGA", "Malagasy Ariary", 2, "Ar"],
  ["MKD", "Macedonian Denar", 2, "den"],
  ["MMK", "Myanmar Kyat", 2, "K"],
  ["MNT", "Mongolian Tugrik", 2, "₮"],
  ["MOP", "Macanese Pataca", 2, "MOP$"],
  ["MRU", "Mauritanian Ouguiya", 2, "UM"],
  ["MUR", "Mauritian Rupee", 2, "Rs"],
  ["MVR", "Maldivian Rufiyaa", 2, "Rf"],
  ["MWK", "Malawian Kwacha", 2, "MK"],
  ["MXN", "Mexican Peso", 2, "MX$"],
  ["MYR", "Malaysian Ringgit", 2, "RM"],
  ["MZN", "Mozambican Metical", 2, "MT"],
  ["NAD", "Namibian Dollar", 2, "N$"],
  ["NGN", "Nigerian Naira", 2, "₦"],
  ["NIO", "Nicaraguan Córdoba", 2, "C$"],
  ["NOK", "Norwegian Krone", 2, "kr"],
  ["NPR", "Nepalese Rupee", 2, "Rs"],
  ["NZD", "New Zealand Dollar", 2, "NZ$"],
  ["OMR", "Omani Rial", 3, "OMR"],
  ["PAB", "Panamanian Balboa", 2, "B/."],
  ["PEN", "Peruvian Sol", 2, "S/"],
  ["PGK", "Papua New Guinean Kina", 2, "K"],
  ["PHP", "Philippine Peso", 2, "₱"],
  ["PKR", "Pakistani Rupee", 2, "Rs"],
  ["PLN", "Polish Zloty", 2, "zł"],
  ["PYG", "Paraguayan Guarani", 0, "₲"],
  ["QAR", "Qatari Riyal", 2, "QAR"],
  ["RON", "Romanian Leu", 2, "lei"],
  ["RSD", "Serbian Dinar", 2, "din"],
  ["RUB", "Russian Ruble", 2, "₽"],
  ["RWF", "Rwandan Franc", 0, "RF"],
  ["SAR", "Saudi Riyal", 2, "SAR"],
  ["SBD", "Solomon Islands Dollar", 2, "SI$"],
  ["SCR", "Seychellois Rupee", 2, "SR"],
  ["SDG", "Sudanese Pound", 2, "SDG"],
  ["SEK", "Swedish Krona", 2, "kr"],
  ["SGD", "Singapore Dollar", 2, "S$"],
  ["SHP", "St. Helena Pound", 2, "£"],
  ["SLE", "Sierra Leonean Leone", 2, "Le"],
  ["SOS", "Somali Shilling", 2, "Sh"],
  ["SRD", "Surinamese Dollar", 2, "Sr$"],
  ["SSP", "South Sudanese Pound", 2, "SS£"],
  ["STN", "São Tomé & Príncipe Dobra", 2, "Db"],
  ["SVC", "Salvadoran Colón", 2, "₡"],
  ["SYP", "Syrian Pound", 2, "SYP"],
  ["SZL", "Swazi Lilangeni", 2, "E"],
  ["THB", "Thai Baht", 2, "฿"],
  ["TJS", "Tajikistani Somoni", 2, "SM"],
  ["TMT", "Turkmenistani Manat", 2, "m"],
  ["TND", "Tunisian Dinar", 3, "DT"],
  ["TOP", "Tongan Paʻanga", 2, "T$"],
  ["TRY", "Turkish Lira", 2, "₺"],
  ["TTD", "Trinidad & Tobago Dollar", 2, "TT$"],
  ["TWD", "New Taiwan Dollar", 2, "NT$"],
  ["TZS", "Tanzanian Shilling", 2, "TSh"],
  ["UAH", "Ukrainian Hryvnia", 2, "₴"],
  ["UGX", "Ugandan Shilling", 0, "USh"],
  ["USD", "US Dollar", 2, "$"],
  ["UYU", "Uruguayan Peso", 2, "$U"],
  ["UZS", "Uzbekistani Som", 2, "soʻm"],
  ["VES", "Venezuelan Bolívar", 2, "Bs.S"],
  ["VND", "Vietnamese Dong", 0, "₫"],
  ["VUV", "Vanuatu Vatu", 0, "VT"],
  ["XAF", "Central African CFA Franc", 0, "FCFA", "CM"],
  ["XCD", "East Caribbean Dollar", 2, "EC$", "AG"],
  ["XCG", "Caribbean Guilder", 2, "Cg", "CW"],
  ["XOF", "West African CFA Franc", 0, "CFA", "SN"],
  ["XPF", "CFP Franc", 0, "CFPF", "PF"],
  ["YER", "Yemeni Rial", 2, "YER"],
  ["ZAR", "South African Rand", 2, "R"],
  ["ZMW", "Zambian Kwacha", 2, "ZK"],
  ["ZWG", "Zimbabwe Gold", 2, "ZiG"],
];

export const CURRENCIES: readonly Currency[] = TABLE.map(
  ([code, name, decimals, symbol, region]) => ({
    code,
    name,
    decimals,
    symbol: symbol || code,
    region: region ?? code.slice(0, 2),
  }),
);

const BY_CODE = new Map(CURRENCIES.map((c) => [c.code, c]));

/** The currency for a code; an unknown code is shown as itself, 2 decimals. */
export function currency(code: string): Currency {
  return (
    BY_CODE.get(code) ?? {
      code,
      name: code,
      decimals: 2,
      symbol: code,
      region: "",
    }
  );
}

/** The flag emoji for the currency's region. */
export function flag(c: Currency): string {
  if (!/^[A-Z]{2}$/.test(c.region)) return "🏳️";
  return String.fromCodePoint(
    ...[...c.region].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65),
  );
}

/** "Nigerian Naira (₦ NGN)", or "Moroccan Dirham (MAD)" without a symbol. */
export function currencyLabel(c: Currency): string {
  return c.symbol === c.code
    ? `${c.name} (${c.code})`
    : `${c.name} (${c.symbol} ${c.code})`;
}
