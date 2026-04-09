export interface Category {
  id: string; name: string; split: string; display_order: number; has_usd: boolean
}
export interface Subcategory {
  id: string; category_id: string; name: string; display_order: number
}
export interface MonthConfig {
  id: string; year: number; month: number; exchange_rate: number; gordo_bruto: number; pool_total: number
}
export interface Expense {
  id: string; month_id: string; category_id: string; subcategory: string
  description: string; currency: string; amount: number; payment_method: string; created_at: string
}
export interface DirectPayment {
  id: string; month_id: string; description: string; amount: number
}
export interface Forecast {
  id: string; month_id: string; category_id: string; subcategory: string; estimated_amount: number; estimated_usd: number
}
export interface Contribution {
  id: string; month_id: string; person: string; usd_amount: number; exchange_rate: number; pesos_amount: number
}
export interface Deduction {
  id: string; month_id: string; person: string; description: string; amount: number
}

export const MN = ["","Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Setiembre","Octubre","Noviembre","Diciembre"]

export const PAYMENTS = ["Itaú Visa","Santander MC","Amex Scotiabank","BBVA Débito","Transferencia","Cash","USA Card"]

export const SUBS: Record<string,string[]> = {
  c01:["ANTEL/ADSL","MOVISTAR"],
  c04:["BENCHU","TIMO"],
  c06:["BRITISH UNIFORMES","BRITISH MATERIALES","BRITISH PASEOS","BRITISH SCHOOL LUNCH","BRITISH OSA","BRITISH OLD BOYS","BRITISH COLECTIVOS","BRITISH REINSCRIPCIÓN","BRITISH CUOTAS COLE","ST ANDREWS UNIFORMES","ST ANDREWS MATERIALES","ST ANDREWS PASEOS","ST ANDREWS SCHOOL LUNCH","ST ANDREWS OSA","ST ANDREWS OLD BOYS","ST ANDREWS COLECTIVOS","ST ANDREWS REINSCRIPCIÓN","ST ANDREWS CUOTAS COLE"],
  c10:["AMEX","BBVA","ITAÚ","SANTANDER"],
  c12:["DIRECT TV","APPLE, SPOTIFY, HBO"],
  c13:["Itaú Gordo","Itaú Nat","BBVA Gordo","Santander Gordo","Santander Nat","Amex Nat","Cash"],
  c16:["HIPOTECA","TRIBUTOS"],
  c19:["SUELDO 1","SUELDO 2","SALARIO VACACIONAL","AGUINALDO","PRESENTISMO","BONDIS"],
  c20:["NAT PATENTES","NAT SEGUROS","NAT PEAJES","NAT NAFTA","NAT LAVADOS","NAT SERVICE","GORDO PATENTES","GORDO SEGUROS","GORDO PEAJES","GORDO NAFTA","GORDO LAVADOS","GORDO SERVICE"],
  c24:["TIMO","NOS"],
  c29:["ALARMA","JARDINERO","PISCINERO","SANITARIA"]
}

export const COLE_GROUPS: Record<string,string[]> = {
  BRITISH: ["UNIFORMES","MATERIALES","PASEOS","SCHOOL LUNCH","OSA","OLD BOYS","COLECTIVOS","REINSCRIPCIÓN","CUOTAS COLE"],
  "ST ANDREWS": ["UNIFORMES","MATERIALES","PASEOS","SCHOOL LUNCH","OSA","OLD BOYS","COLECTIVOS","REINSCRIPCIÓN","CUOTAS COLE"]
}

export const NAFTA_GROUPS: Record<string,string[]> = {
  NAT: ["PATENTES","SEGUROS","PEAJES","NAFTA","LAVADOS","SERVICE"],
  GORDO: ["PATENTES","SEGUROS","PEAJES","NAFTA","LAVADOS","SERVICE"]
}

export const CAT_ICONS: Record<string,string> = {
  c01:"📡",c02:"👶",c03:"📋",c04:"🏥",c05:"⚽",c06:"🎓",c07:"🏛️",c08:"🏠",
  c09:"🔨",c10:"💳",c11:"🎂",c12:"📺",c13:"💊",c14:"🔥",c15:"👨‍👩‍👦",c16:"🏦",
  c17:"🏛️",c18:"🪵",c19:"🧹",c20:"⛽",c21:"💧",c22:"✂️",c23:"📚",c24:"🧠",
  c25:"🎁",c26:"👔",c27:"🍽️",c28:"🚿",c29:"🔧",c30:"🛒",c31:"⚡"
}

export const CAT_COLORS: Record<string,string> = {
  c01:"#378ADD",c02:"#D4537E",c03:"#888780",c04:"#D4537E",c05:"#1D9E75",c06:"#378ADD",
  c07:"#888780",c08:"#D85A30",c09:"#D85A30",c10:"#888780",c11:"#D4537E",c12:"#7F77DD",
  c13:"#1D9E75",c14:"#D85A30",c15:"#EF9F27",c16:"#378ADD",c17:"#888780",c18:"#D85A30",
  c19:"#1D9E75",c20:"#EF9F27",c21:"#378ADD",c22:"#D4537E",c23:"#7F77DD",c24:"#7F77DD",
  c25:"#D4537E",c26:"#D85A30",c27:"#D85A30",c28:"#378ADD",c29:"#7F77DD",c30:"#EF9F27",c31:"#EF9F27"
}

export const CAT_BG: Record<string,string> = {
  c01:"#E6F1FB",c02:"#FBEAF0",c03:"#F1EFE8",c04:"#FBEAF0",c05:"#E1F5EE",c06:"#E6F1FB",
  c07:"#F1EFE8",c08:"#FAECE7",c09:"#FAECE7",c10:"#F1EFE8",c11:"#FBEAF0",c12:"#EEEDFE",
  c13:"#E1F5EE",c14:"#FAECE7",c15:"#FAEEDA",c16:"#E6F1FB",c17:"#F1EFE8",c18:"#FAECE7",
  c19:"#E1F5EE",c20:"#FAEEDA",c21:"#E6F1FB",c22:"#FBEAF0",c23:"#EEEDFE",c24:"#EEEDFE",
  c25:"#FBEAF0",c26:"#FAECE7",c27:"#FAECE7",c28:"#E6F1FB",c29:"#EEEDFE",c30:"#FAEEDA",c31:"#FAEEDA"
}

export const fmt = (n: number) => new Intl.NumberFormat("es-UY",{minimumFractionDigits:2,maximumFractionDigits:2}).format(n)
export const fmt0 = (n: number) => new Intl.NumberFormat("es-UY",{maximumFractionDigits:0}).format(Math.round(n))
export const mkKey = (y: number, m: number) => `${y}-${String(m).padStart(2,"0")}`
