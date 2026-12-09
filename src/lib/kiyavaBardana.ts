import { InvoiceItemRow, HsnSummaryRow, KiyavaInvoice } from '@/types/kiyavaBilling'

export interface BardanaItemBreakdown {
  itemId: string
  description: string
  hsnSac: string
  itemValue: number
  bardanaShare: number
  taxableValue: number
  taxRate: number
  cgstRate: number
  cgstAmount: number
  sgstRate: number
  sgstAmount: number
  igstRate: number
  igstAmount: number
  totalTaxAmount: number
  formulaText: string
}

export interface BardanaCalculationResult {
  itemsSubtotal: number
  bardanaTotal: number
  totalTaxableValue: number
  itemBreakdowns: BardanaItemBreakdown[]
  hsnSummary: HsnSummaryRow[]
  cgstTotal: number
  sgstTotal: number
  igstTotal: number
  totalTaxAmount: number
}

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100

/**
 * Resolves the Bardana & Majdori amount for a Kiyava purchase invoice.
 * Kept strictly scoped to PURCHASE invoices; returns 0 for non-purchase or missing values.
 */
export function getInvoiceBardanaAmount(invoice?: Partial<KiyavaInvoice> | null): number {
  if (!invoice || (invoice.type || 'SALE') !== 'PURCHASE') return 0
  const val = Number(invoice.bardanaMajdori ?? invoice.otherCharges ?? 0)
  return Number.isFinite(val) && val > 0 ? round2(val) : 0
}

/**
 * Resolves the Freight GST rate (0, 5, or 18) for a Kiyava purchase invoice,
 * falling back to the SAC 9965 row in hsnSummary if persisted via MongoDB.
 */
export function getInvoiceFreightTaxRate(invoice?: Partial<KiyavaInvoice> | null): number {
  if (!invoice || (invoice.type || 'SALE') !== 'PURCHASE') return 0
  if (invoice.freightTaxRate !== undefined && invoice.freightTaxRate !== null) {
    return Number(invoice.freightTaxRate) || 0
  }
  const freightHsn = (invoice.hsnSummary || []).find((h) => h.hsnSac === '9965')
  if (!freightHsn) return 0
  const rate = Number(freightHsn.igstRate || (freightHsn.cgstRate + freightHsn.sgstRate) || 0)
  return Number.isFinite(rate) ? rate : 0
}

/**
 * Appropriates Bardana & Majdori proportionately across items by Item Purchase Value,
 * matching TallyPrime GST Tax Analysis: (TotalBardana / ItemsSubtotal) * ItemValue.
 */
export function calculateBardanaBreakdown(
  items: InvoiceItemRow[],
  bardanaMajdori: number,
  isInterState: boolean
): BardanaCalculationResult {
  const safeBardana = Number.isFinite(bardanaMajdori) && bardanaMajdori > 0 ? round2(bardanaMajdori) : 0
  const itemsSubtotal = round2(items.reduce((sum, it) => sum + (Number(it.amount) || 0), 0))

  // Compute raw proportional shares rounded to 2 decimals
  const rawShares = items.map((it) => {
    const amt = Number(it.amount) || 0
    if (safeBardana <= 0 || itemsSubtotal <= 0 || amt <= 0) return 0
    return round2((safeBardana / itemsSubtotal) * amt)
  })

  // Adjust any 0.01-0.02 rounding residual on the last positive-value item so total matches safeBardana exactly
  if (safeBardana > 0 && itemsSubtotal > 0) {
    const sumShares = round2(rawShares.reduce((s, v) => s + v, 0))
    const diff = round2(safeBardana - sumShares)
    if (diff !== 0) {
      let lastPositiveIdx = -1
      for (let i = items.length - 1; i >= 0; i--) {
        if ((Number(items[i].amount) || 0) > 0) {
          lastPositiveIdx = i
          break
        }
      }
      if (lastPositiveIdx !== -1) {
        rawShares[lastPositiveIdx] = round2(Math.max(0, rawShares[lastPositiveIdx] + diff))
      }
    }
  }

  const fmt = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  const itemBreakdowns: BardanaItemBreakdown[] = items.map((it, idx) => {
    const itemValue = round2(Number(it.amount) || 0)
    const bardanaShare = rawShares[idx] || 0
    const taxableValue = round2(itemValue + bardanaShare)
    const taxRate = Number(it.taxRate ?? 5)
    const hsnSac = it.hsnSac || it.hsnCode || '12119011'

    let cgstRate = 0
    let cgstAmount = 0
    let sgstRate = 0
    let sgstAmount = 0
    let igstRate = 0
    let igstAmount = 0

    if (isInterState) {
      igstRate = taxRate
      igstAmount = round2((taxableValue * taxRate) / 100)
    } else {
      const halfRate = taxRate / 2
      cgstRate = halfRate
      sgstRate = halfRate
      cgstAmount = round2((taxableValue * halfRate) / 100)
      sgstAmount = round2((taxableValue * halfRate) / 100)
    }

    const totalTaxAmount = isInterState ? igstAmount : round2(cgstAmount + sgstAmount)
    const formulaText =
      safeBardana > 0 && itemsSubtotal > 0
        ? `(${fmt(safeBardana)} / ${fmt(itemsSubtotal)} * ${fmt(itemValue)})`
        : ''

    return {
      itemId: it.id,
      description: it.description || '',
      hsnSac,
      itemValue,
      bardanaShare,
      taxableValue,
      taxRate,
      cgstRate,
      cgstAmount,
      sgstRate,
      sgstAmount,
      igstRate,
      igstAmount,
      totalTaxAmount,
      formulaText
    }
  })

  // Aggregate HSN Summary grouped by HSN + Tax Rate so rates never collide
  const hsnMap = new Map<
    string,
    {
      hsnSac: string
      taxRate: number
      taxableValue: number
      cgstAmount: number
      sgstAmount: number
      igstAmount: number
    }
  >()

  itemBreakdowns.forEach((b) => {
    const mapKey = `${b.hsnSac}__${b.taxRate}`
    const existing = hsnMap.get(mapKey) || {
      hsnSac: b.hsnSac,
      taxRate: b.taxRate,
      taxableValue: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0
    }
    existing.taxableValue = round2(existing.taxableValue + b.taxableValue)
    existing.cgstAmount = round2(existing.cgstAmount + b.cgstAmount)
    existing.sgstAmount = round2(existing.sgstAmount + b.sgstAmount)
    existing.igstAmount = round2(existing.igstAmount + b.igstAmount)
    hsnMap.set(mapKey, existing)
  })

  const hsnSummary: HsnSummaryRow[] = Array.from(hsnMap.values()).map((entry) => {
    if (isInterState) {
      const igstAmt =
        safeBardana > 0 ? entry.igstAmount : round2((entry.taxableValue * entry.taxRate) / 100)
      return {
        hsnSac: entry.hsnSac,
        taxableValue: entry.taxableValue,
        cgstRate: 0,
        cgstAmount: 0,
        sgstRate: 0,
        sgstAmount: 0,
        igstRate: entry.taxRate,
        igstAmount: igstAmt,
        totalTaxAmount: igstAmt
      }
    } else {
      const halfRate = entry.taxRate / 2
      const halfCgst =
        safeBardana > 0 ? entry.cgstAmount : round2((entry.taxableValue * halfRate) / 100)
      const halfSgst =
        safeBardana > 0 ? entry.sgstAmount : round2((entry.taxableValue * halfRate) / 100)
      return {
        hsnSac: entry.hsnSac,
        taxableValue: entry.taxableValue,
        cgstRate: halfRate,
        cgstAmount: halfCgst,
        sgstRate: halfRate,
        sgstAmount: halfSgst,
        igstRate: 0,
        igstAmount: 0,
        totalTaxAmount: round2(halfCgst + halfSgst)
      }
    }
  })

  const cgstTotal = round2(hsnSummary.reduce((sum, r) => sum + r.cgstAmount, 0))
  const sgstTotal = round2(hsnSummary.reduce((sum, r) => sum + r.sgstAmount, 0))
  const igstTotal = round2(hsnSummary.reduce((sum, r) => sum + r.igstAmount, 0))
  const totalTaxAmount = isInterState ? igstTotal : round2(cgstTotal + sgstTotal)
  const totalTaxableValue = round2(itemsSubtotal + safeBardana)

  return {
    itemsSubtotal,
    bardanaTotal: safeBardana,
    totalTaxableValue,
    itemBreakdowns,
    hsnSummary,
    cgstTotal,
    sgstTotal,
    igstTotal,
    totalTaxAmount
  }
}
