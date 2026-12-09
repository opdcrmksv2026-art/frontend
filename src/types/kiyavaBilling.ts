export interface CompanyProfile {
  id: string
  name: string
  tagline?: string
  addressLine1: string
  addressLine2?: string
  city: string
  state: string
  stateCode: string
  pincode: string
  gstin: string
  pan?: string
  email?: string
  phone: string
  bankName: string
  branch: string
  accountNo: string
  ifscCode: string
  terms?: string[]
  declaration?: string
  isDefault?: boolean
}

export interface PartyProfile {
  id: string
  name: string
  contactPerson?: string
  addressLine1: string
  addressLine2?: string
  city: string
  state: string
  stateCode: string
  pincode: string
  gstin: string
  phone: string
  email?: string
  transport?: string
  station?: string
}

export interface CatalogItem {
  id: string
  name: string
  hsnCode: string
  defaultUnit: string
  defaultRate: number
  defaultTaxRate: number // e.g. 5, 12, 18
  description?: string
  category?: 'raw_material' | 'packaging' | 'herb' | 'medicine' | 'general'
  quantity?: number
  packing?: string
  opdSection?: string // e.g. 'SOLAN OPD SALE', 'SABATHU OPD SALE', 'COD SALE', 'ONLINE SALE', 'CENTRAL GODOWN'
  sectionAllocations?: { section: string; quantity: number }[]
}

export interface InvoiceItemRow {
  id: string
  description: string
  hsnSac: string
  hsnCode?: string // Flexible alias across OPD and B2B invoices
  quantity: number
  unit: string
  rate: number // Tax exclusive rate
  rateInclTax?: number // Tax inclusive rate
  taxRate: number // Tax percentage e.g. 5, 12, 18, 0
  discountPercent: number
  amount: number // Final line total = Qty * Rate * (1 - Disc/100)
  godownSection?: string // e.g. 'SOLAN OPD SALE', 'SABATHU OPD SALE', 'COD SALE', 'ONLINE SALE', 'CENTRAL GODOWN'
  bardanaShare?: number // Proportional Bardana & Majdori share allocated by item value (Kiyava Purchase only)
  taxableValue?: number // item.amount + bardanaShare
}

export interface HsnSummaryRow {
  hsnSac: string
  taxableValue: number
  cgstRate: number
  cgstAmount: number
  sgstRate: number
  sgstAmount: number
  igstRate: number
  igstAmount: number
  totalTaxAmount: number
}

export interface KiyavaInvoice {
  id: string
  type?: 'PURCHASE' | 'SALE' // Optional for backwards compatibility, but we'll default it
  invoiceNo: string
  refNo?: string
  invoiceDate: string // YYYY-MM-DD
  dueDate?: string
  poNo?: string
  eWayBillNo?: string
  transport?: string
  vehicleNo?: string
  station?: string
  grRrNo?: string
  salesmanName?: string
  paymentTerms?: string
  placeOfSupply: string
  placeOfSupplyCode: string
  reverseCharge: 'N' | 'Y'
  totalBags?: string
  matCenter?: string
  disease?: string
  targetGodown?: string // Destination Godown/Section for purchase stock (e.g. SOLAN OPD SALE)

  // Company / Seller info
  company: CompanyProfile

  // Party / Buyer info
  buyer: PartyProfile
  shippedToSameAsBilled: boolean
  shippedTo?: PartyProfile

  // Item rows
  items: InvoiceItemRow[]

  // Totals & Financials
  subtotal: number
  totalQuantity: number
  isInterState: boolean // true = IGST, false = CGST + SGST

  // Tax calculations
  cgstAmount: number
  sgstAmount: number
  igstAmount: number
  totalTaxAmount: number

  // Adjustments
  freightCharges: number
  freightTaxRate?: number // GST % on Freight (0, 5, 18) in Kiyava Purchase
  otherCharges: number
  bardanaMajdori?: number // Additional Bardana & Majdori appropriated by item value (Kiyava Purchase only)
  extraDiscount: number
  roundOff: number
  grandTotal: number

  // Words
  amountInWords: string
  taxInWords: string

  // HSN Breakdown
  hsnSummary: HsnSummaryRow[]

  // Status & Metadata
  status: 'PAID' | 'PENDING' | 'CANCELLED'
  paymentMode: string
  notes?: string
  createdAt: string
  updatedAt: string
}

export interface OpeningStockEntry {
  id: string
  itemId: string
  itemName: string
  date: string // YYYY-MM-DD
  unit: string
  quantity: number
}

export interface RawMaterialConsumed {
  itemId: string
  itemName: string
  quantity: number
  unit: string
  rate?: number
  amount?: number
}

export interface ManufacturingLog {
  id: string
  date: string
  batchNo?: string
  finishedGoodItemId: string
  finishedGoodName: string
  producedQuantity: number
  transferredToFactoryQty?: number
  transferredToStoreQty?: number
  unit: string
  costAllocationPercent?: number
  rawMaterialsConsumed: RawMaterialConsumed[]
  totalComponentsCost?: number
  additionalCost?: number
  effectiveCost?: number
  effectiveRatePerUnit?: number
  notes?: string
}

export interface StockTransferLog {
  id: string
  date: string
  batchId?: string
  batchNo?: string
  itemId: string
  itemName: string
  targetFinishedGood?: string // Target finished good being produced/prepared
  quantity: number
  wasteQuantity?: number // Processing/grinding waste when transferring Factory -> Store
  unit: string
  direction: 'STORE_TO_FACTORY' | 'FACTORY_TO_STORE'
  purpose?: string // Reason / Purpose for sending stock (e.g. Manufacturing, Packing, Sale Dispatch)
  notes?: string
  createdAt: string
}


