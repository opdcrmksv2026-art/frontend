"use client"

import React, { useState, useEffect, useRef } from 'react'
import {
  CompanyProfile,
  PartyProfile,
  CatalogItem,
  InvoiceItemRow,
  HsnSummaryRow,
  KiyavaInvoice
} from '@/types/kiyavaBilling'
import { numberToIndianWords } from '@/lib/tallyNumberToWords'
import { calculateBardanaBreakdown, getInvoiceBardanaAmount, getInvoiceFreightTaxRate } from '@/lib/kiyavaBardana'
import { TallyTaxAnalysisTable } from '@/components/kiyava/KiyavaPurchaseTaxAnalysisModal'
import { API_URL } from '@/lib/apiConfig'
import {
  Plus,
  Trash2,
  Building2,
  Users,
  Printer,
  Save,
  RotateCcw,
  Package,
  Calendar,
  Truck,
  HelpCircle,
  FileSpreadsheet,
  Loader2,
  Warehouse,
  Scale,
  ChevronDown,
  ChevronUp
} from 'lucide-react'

interface KiyavaInvoiceFormProps {
  companies: CompanyProfile[]
  parties: PartyProfile[]
  catalog: CatalogItem[]
  invoices?: KiyavaInvoice[]
  onSaveInvoice: (invoice: KiyavaInvoice, shouldPrint?: boolean) => void
  onOpenCompanyModal: () => void
  onOpenPartyModal: () => void
  onOpenCatalogModal: () => void
  onSaveParty?: (party: PartyProfile) => void
  initialInvoice?: KiyavaInvoice | null
  onCancel?: () => void
  defaultInvoiceType?: 'SALE' | 'PURCHASE'
  isMaxxi?: boolean
  isKiyava?: boolean
}

export default function KiyavaInvoiceForm({
  companies,
  parties,
  catalog,
  invoices,
  onSaveInvoice,
  onOpenCompanyModal,
  onOpenPartyModal,
  onOpenCatalogModal,
  onSaveParty,
  initialInvoice,
  onCancel,
  defaultInvoiceType,
  isMaxxi = false,
  isKiyava = false
}: KiyavaInvoiceFormProps) {
  // 1. Company / Seller
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>(
    initialInvoice?.company.id || companies.find((c) => c.isDefault)?.id || companies[0]?.id || ''
  )

  // 2. Buyer / Party
  const defaultParty = 
    parties.find((p) => p.name.toUpperCase().includes('KARAN')) || 
    parties.find((p) => !p.name.toUpperCase().includes('KIYAVA')) || 
    parties[0]

  const initialParty = initialInvoice?.buyer
    ? parties.find(
        (p) =>
          p.id === initialInvoice.buyer.id ||
          p.name.toLowerCase() === initialInvoice.buyer.name.toLowerCase()
      ) || initialInvoice.buyer
    : defaultParty

  const [selectedPartyId, setSelectedPartyId] = useState<string>(
    initialParty?.id || defaultParty?.id || ''
  )
  const [partySearchQuery, setPartySearchQuery] = useState('')
  const [isPartySearchOpen, setIsPartySearchOpen] = useState(false)
  const [activeAutocomplete, setActiveAutocomplete] = useState<{
    rowId: string
    top: number
    left: number
    width: number
  } | null>(null)
  const [patientResults, setPatientResults] = useState<any[]>([])
  const partySearchRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!selectedPartyId && parties.length > 0) {
      const preferred = parties.find((p) => p.name.toUpperCase().includes('KARAN')) || parties[0]
      if (preferred) setSelectedPartyId(preferred.id)
    }
  }, [parties, selectedPartyId])

  useEffect(() => {
    if (!selectedCompanyId && companies.length > 0) {
      const preferred = companies.find((c) => c.isDefault) || companies.find((c) => c.name.toUpperCase().includes('KIYAVA')) || companies[0]
      if (preferred) setSelectedCompanyId(preferred.id)
    }
  }, [companies, selectedCompanyId])

  useEffect(() => {
    const fetchPatients = async () => {
      if (!partySearchQuery || partySearchQuery.length < 2) {
        setPatientResults([])
        return
      }
      try {
        const res = await fetch(`${API_URL}/api/patients`)
        if (res.ok) {
          const data = await res.json()
          const matched = data.filter((p: any) => 
            p.name.toLowerCase().includes(partySearchQuery.toLowerCase()) || 
            (p.whatsappNumber && p.whatsappNumber.includes(partySearchQuery)) ||
            (p.uniqueId && p.uniqueId.includes(partySearchQuery))
          )
          setPatientResults(matched)
        }
      } catch (err) {
        console.error("Failed to fetch patients", err)
      }
    }
    const delay = setTimeout(fetchPatients, 300)
    return () => clearTimeout(delay)
  }, [partySearchQuery])

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (partySearchRef.current && !partySearchRef.current.contains(event.target as Node)) {
        setIsPartySearchOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  // 3. Invoice Header
  const [invoiceNo, setInvoiceNo] = useState<string>(
    initialInvoice?.invoiceNo || `${Math.floor(10 + Math.random() * 90)}`
  )
  const [refNo, setRefNo] = useState<string>(initialInvoice?.refNo || '')
  const [invoiceDate, setInvoiceDate] = useState<string>(
    initialInvoice?.invoiceDate || new Date().toISOString().split('T')[0]
  )
  const [eWayBillNo, setEWayBillNo] = useState<string>(initialInvoice?.eWayBillNo || '')
  const [transport, setTransport] = useState<string>(initialInvoice?.transport || 'Direct')
  const [vehicleNo, setVehicleNo] = useState<string>(initialInvoice?.vehicleNo || '')
  const [station, setStation] = useState<string>(initialInvoice?.station || '')
  const [paymentTerms, setPaymentTerms] = useState<string>(initialInvoice?.paymentTerms || 'Bank Transfer / Cash')
  const [totalBags, setTotalBags] = useState<string>(initialInvoice?.totalBags || '')
  const [matCenter, setMatCenter] = useState<string>(initialInvoice?.matCenter || 'KSV Store')
  const [reverseCharge, setReverseCharge] = useState<'N' | 'Y'>(initialInvoice?.reverseCharge || 'N')
  const [invoiceType, setInvoiceType] = useState<'SALE' | 'PURCHASE'>(initialInvoice?.type || defaultInvoiceType || 'SALE')
  const [targetGodown, setTargetGodown] = useState<string>(initialInvoice?.targetGodown || 'SOLAN OPD SALE')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Real-time Stock calculation per medicine per Godown Section
  const getSectionStock = (itemName?: string, section?: string): number => {
    if (!itemName || !itemName.trim()) return 0
    const cleanStr = (s?: string) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim()
    const targetClean = cleanStr(itemName)
    const targetSec = (section || targetGodown || 'SOLAN OPD SALE').trim().toUpperCase()

    let stock = 0

    // 1. Calculate from Invoices (Purchases & Sales)
    ;(invoices || []).forEach((inv) => {
      const isPurchase = (inv.type || 'SALE').toUpperCase() === 'PURCHASE'
      const isSale = (inv.type || 'SALE').toUpperCase() === 'SALE'
      if (!isPurchase && !isSale) return

      (inv.items || []).forEach((row: any) => {
        const rClean = cleanStr(row.description || row.name)
        const rSec = (row.godownSection || (inv as any).targetGodown || 'SOLAN OPD SALE').trim().toUpperCase()
        if (rClean === targetClean && rSec === targetSec) {
          const q = Number(row.quantity) || 0
          stock += isPurchase ? q : -q
        }
      })
    })

    // 2. Calculate from Godown Movement Logs (localStorage)
    try {
      const storedLogs = JSON.parse(localStorage.getItem('maxxi_godown_movement_logs') || '[]')
      if (Array.isArray(storedLogs)) {
        storedLogs.forEach((log: any) => {
          if (log.referenceNo && (invoices || []).some(inv => inv.invoiceNo === log.referenceNo)) return
          const lClean = cleanStr(log.itemName)
          const lSec = (log.section || 'SOLAN OPD SALE').trim().toUpperCase()
          if (lClean === targetClean && lSec === targetSec) {
            const q = Number(log.quantity) || 0
            stock += log.type === 'INWARD' ? q : -q
          }
        })
      }
    } catch (_) {}

    // 3. Fallback to catalog item with matching opdSection if no invoice history
    if (stock === 0) {
      const matched = catalog.find(c => cleanStr(c.name) === targetClean && (c.opdSection || 'SOLAN OPD SALE').trim().toUpperCase() === targetSec)
      if (matched && matched.quantity !== undefined) {
        stock = Number(matched.quantity) || 0
      }
    }

    return Math.max(0, stock)
  }

  // 4. Line Items Grid (Starts clean with 1 clean item row, no dummy data!)
  const [items, setItems] = useState<InvoiceItemRow[]>(
    initialInvoice?.items && initialInvoice.items.length > 0
      ? initialInvoice.items.map((it) => ({ ...it, godownSection: it.godownSection || initialInvoice.targetGodown || 'SOLAN OPD SALE' }))
      : [
          {
            id: '1',
            description: '',
            hsnSac: '12119011',
            quantity: 1,
            unit: 'kg',
            rate: 0,
            taxRate: 5,
            discountPercent: 0,
            amount: 0,
            godownSection: initialInvoice?.targetGodown || 'SOLAN OPD SALE'
          }
        ]
  )

  // 5. Adjustments
  const isKiyavaPurchase = Boolean(isKiyava && invoiceType === 'PURCHASE')
  const [freightCharges, setFreightCharges] = useState<number>(initialInvoice?.freightCharges || 0)
  const [freightTaxRate, setFreightTaxRate] = useState<number>(
    isKiyavaPurchase ? getInvoiceFreightTaxRate(initialInvoice) : 0
  )
  const [bardanaMajdori, setBardanaMajdori] = useState<number>(
    isKiyavaPurchase ? getInvoiceBardanaAmount(initialInvoice) : 0
  )
  const [showTaxAnalysis, setShowTaxAnalysis] = useState<boolean>(true)
  const [extraDiscount, setExtraDiscount] = useState<number>(initialInvoice?.extraDiscount || 0)
  const [notes, setNotes] = useState<string>(initialInvoice?.notes || '')
  const [disease, setDisease] = useState<string>(initialInvoice?.disease || '')
  const [taxMode, setTaxMode] = useState<'AUTO' | 'INTRA' | 'INTER'>('AUTO')

  // Active Company & Party
  const currentCompany = companies.find((c) => c.id === selectedCompanyId) || companies[0]
  const currentBuyer =
    parties.find((p) => p.id === selectedPartyId) ||
    parties.find((p) => initialInvoice?.buyer && (p.id === initialInvoice.buyer.id || p.name.toLowerCase() === initialInvoice.buyer.name.toLowerCase())) ||
    (initialInvoice?.buyer && initialInvoice.buyer.name ? initialInvoice.buyer : null) ||
    parties.find((p) => p.name.toUpperCase().includes('KARAN')) ||
    parties[0]

  // Inter-state detection
  const isInterState =
    taxMode === 'INTER'
      ? true
      : taxMode === 'INTRA'
      ? false
      : currentCompany && currentBuyer
      ? currentCompany.stateCode !== currentBuyer.stateCode
      : false

  // Handle Item Row Changes
  const handleItemChange = (id: string, field: keyof InvoiceItemRow, value: any) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item
        const updated = { ...item, [field]: value }

        if (field === 'quantity' || field === 'rate' || field === 'discountPercent') {
          const qty = field === 'quantity' ? parseFloat(value) || 0 : item.quantity
          const rate = field === 'rate' ? parseFloat(value) || 0 : item.rate
          const disc = field === 'discountPercent' ? parseFloat(value) || 0 : item.discountPercent
          const gross = qty * rate
          const net = gross - (gross * disc) / 100
          updated.amount = Math.round(net * 100) / 100
          updated.rateInclTax = Math.round(rate * (1 + (item.taxRate || 0) / 100) * 100) / 100
        }

        if (field === 'taxRate') {
          const tax = parseFloat(value) || 0
          updated.rateInclTax = Math.round(item.rate * (1 + tax / 100) * 100) / 100
        }

        return updated
      })
    )
  }

  // Quick Catalog Picker in Row
  const handleSelectCatalogItem = (rowId: string, catalogItemId: string) => {
    const found = catalog.find((c) => c.id === catalogItemId)
    if (!found) return

    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== rowId) return item
        const qty = item.quantity > 0 ? item.quantity : 1
        const rate = found.defaultRate
        const disc = item.discountPercent || 0
        const gross = qty * rate
        const net = gross - (gross * disc) / 100

        return {
          ...item,
          description: found.name,
          hsnSac: found.hsnCode,
          quantity: qty,
          unit: found.defaultUnit,
          rate: rate,
          taxRate: found.defaultTaxRate,
          rateInclTax: Math.round(rate * (1 + found.defaultTaxRate / 100) * 100) / 100,
          amount: Math.round(net * 100) / 100
        }
      })
    )
  }

  // Add Row
  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `it_${Date.now()}`,
        description: '',
        hsnSac: '12119011',
        quantity: 1,
        unit: 'kg',
        rate: 0,
        taxRate: 5,
        discountPercent: 0,
        amount: 0,
        godownSection: targetGodown || 'SOLAN OPD SALE'
      }
    ])
  }

  // Remove Row
  const handleRemoveItem = (id: string) => {
    if (items.length === 1) {
      setItems([
        {
          id: '1',
          description: '',
          hsnSac: '12119011',
          quantity: 1,
          unit: 'kg',
          rate: 0,
          taxRate: 5,
          discountPercent: 0,
          amount: 0,
          godownSection: targetGodown || 'SOLAN OPD SALE'
        }
      ])
      return
    }
    setItems((prev) => prev.filter((it) => it.id !== id))
  }

  // Clear Form
  const handleClear = () => {
    if (confirm('Clear form fields and start new voucher?')) {
      setInvoiceNo(`${Math.floor(10 + Math.random() * 90)}`)
      setRefNo('')
      setFreightCharges(0)
      setFreightTaxRate(0)
      setBardanaMajdori(0)
      setExtraDiscount(0)
      setNotes('')
      setItems([
        {
          id: '1',
          description: '',
          hsnSac: '12119011',
          quantity: 1,
          unit: 'kg',
          rate: 0,
          taxRate: 5,
          discountPercent: 0,
          amount: 0,
          godownSection: targetGodown || 'SOLAN OPD SALE'
        }
      ])
    }
  }

  // Calculations
  const subtotal = items.reduce((sum, it) => sum + (it.amount || 0), 0)
  const totalQuantity = items.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0)
  const activeBardana = isKiyavaPurchase ? Math.max(0, Number(bardanaMajdori) || 0) : 0
  const activeFreightTaxRate = isKiyavaPurchase ? (Number(freightTaxRate) || 0) : 0

  // Proportionate Bardana & Majdori + HSN Breakdown (strictly active in Kiyava Purchase)
  const bardanaCalc = calculateBardanaBreakdown(items, activeBardana, isInterState)

  // Freight GST (5% or 18%) in Kiyava Purchase
  const freightTaxable = Math.max(0, Number(freightCharges) || 0)
  const freightIgstAmt =
    isInterState && freightTaxable > 0 && activeFreightTaxRate > 0
      ? Math.round(((freightTaxable * activeFreightTaxRate) / 100) * 100) / 100
      : 0
  const freightHalfAmt =
    !isInterState && freightTaxable > 0 && activeFreightTaxRate > 0
      ? Math.round(((freightTaxable * (activeFreightTaxRate / 2)) / 100) * 100) / 100
      : 0
  const freightTaxTotal = isInterState ? freightIgstAmt : Math.round(freightHalfAmt * 2 * 100) / 100

  const hsnSummary: HsnSummaryRow[] =
    freightTaxable > 0 && activeFreightTaxRate > 0
      ? [
          ...bardanaCalc.hsnSummary,
          {
            hsnSac: '9965',
            taxableValue: freightTaxable,
            cgstRate: isInterState ? 0 : activeFreightTaxRate / 2,
            cgstAmount: isInterState ? 0 : freightHalfAmt,
            sgstRate: isInterState ? 0 : activeFreightTaxRate / 2,
            sgstAmount: isInterState ? 0 : freightHalfAmt,
            igstRate: isInterState ? activeFreightTaxRate : 0,
            igstAmount: freightIgstAmt,
            totalTaxAmount: freightTaxTotal
          }
        ]
      : bardanaCalc.hsnSummary

  const cgstTotal = Math.round((bardanaCalc.cgstTotal + (isInterState ? 0 : freightHalfAmt)) * 100) / 100
  const sgstTotal = Math.round((bardanaCalc.sgstTotal + (isInterState ? 0 : freightHalfAmt)) * 100) / 100
  const igstTotal = Math.round((bardanaCalc.igstTotal + (isInterState ? freightIgstAmt : 0)) * 100) / 100
  const totalTaxAmount = isInterState ? igstTotal : Math.round((cgstTotal + sgstTotal) * 100) / 100

  const rawGrandTotal = subtotal + activeBardana + totalTaxAmount + freightCharges - extraDiscount
  const roundedGrandTotal = Math.round(rawGrandTotal)
  const roundOff = Math.round((roundedGrandTotal - rawGrandTotal) * 100) / 100

  const amountInWords = numberToIndianWords(roundedGrandTotal, 'INR', 'Only')
  const taxInWords = numberToIndianWords(totalTaxAmount, 'INR', 'Only')

  // Submit Invoice
  const handleFormSubmit = (e: React.FormEvent, shouldPrint: boolean = false) => {
    e.preventDefault()
    if (!currentCompany) {
      alert('⚠️ Company / Seller is required. Please select a company.')
      return
    }
    if (!currentBuyer) {
      alert('⚠️ Party / Buyer is required. Please select or add a buyer.')
      return
    }

    // Filter out completely empty items if any
    const validItems = items.filter((it) => it.description.trim() || it.amount > 0)
    if (validItems.length === 0) {
      alert('⚠️ Please add at least one product item to the bill before saving.')
      return
    }
    const itemsToSave = (validItems.length > 0 ? validItems : items).map((it) => {
      const bItem = bardanaCalc.itemBreakdowns.find((b) => b.itemId === it.id)
      return {
        ...it,
        quantity: Number(it.quantity) || 0,
        rate: Number(it.rate) || 0,
        discountPercent: Number(it.discountPercent) || 0,
        godownSection: it.godownSection || targetGodown || 'SOLAN OPD SALE',
        ...(isKiyavaPurchase
          ? {
              bardanaShare: bItem?.bardanaShare || 0,
              taxableValue: bItem?.taxableValue ?? (Number(it.amount) || 0)
            }
          : {})
      }
    })

    const invoice: KiyavaInvoice = {
      id: initialInvoice?.id || `inv_${Date.now()}`,
      type: invoiceType,
      invoiceNo: invoiceNo || '1',
      refNo,
      invoiceDate,
      placeOfSupply: `${currentBuyer.state} (${currentBuyer.stateCode})`,
      placeOfSupplyCode: currentBuyer.stateCode,
      reverseCharge,
      transport,
      vehicleNo,
      station: station || currentBuyer.city,
      eWayBillNo,
      paymentTerms,
      totalBags,
      matCenter,
      targetGodown: targetGodown || 'SOLAN OPD SALE',
      company: currentCompany,
      buyer: currentBuyer,
      shippedToSameAsBilled: true,
      items: itemsToSave,
      subtotal,
      totalQuantity,
      isInterState,
      cgstAmount: cgstTotal,
      sgstAmount: sgstTotal,
      igstAmount: igstTotal,
      totalTaxAmount,
      freightCharges,
      ...(isKiyavaPurchase ? { freightTaxRate: activeFreightTaxRate } : {}),
      otherCharges: activeBardana,
      ...(isKiyavaPurchase ? { bardanaMajdori: activeBardana } : {}),
      extraDiscount,
      roundOff,
      grandTotal: roundedGrandTotal,
      amountInWords,
      taxInWords,
      hsnSummary,
      status: 'PAID',
      paymentMode: paymentTerms,
      notes,
      disease,
      createdAt: initialInvoice?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }

    setIsSubmitting(true)
    try {
      onSaveInvoice(invoice, shouldPrint)
    } finally {
      setTimeout(() => setIsSubmitting(false), 500)
    }
  }

  return (
    <form onSubmit={(e) => handleFormSubmit(e, false)} className="space-y-5 animate-in fade-in duration-300">
      {/* Tally Voucher Top Header Bar */}
      <div className="bg-[#0f172a] text-white rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border border-slate-800 shadow-xl">
        <div className="flex flex-wrap items-center gap-3">
          {(currentCompany?.name?.toUpperCase().includes('KSV') || currentCompany?.name?.toUpperCase().includes('KARAN')) && invoiceType === 'SALE' && (
            <div className="flex items-center gap-2 bg-slate-800/80 border border-slate-700 rounded-xl p-1">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider pl-2.5 pr-1">
                Deduct Stock From:
              </span>
              <button
                type="button"
                onClick={() => setMatCenter('KSV Store')}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                  matCenter !== 'KSV Factory'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-slate-700'
                }`}
              >
                🏪 KSV Store
              </button>
              <button
                type="button"
                onClick={() => setMatCenter('KSV Factory')}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                  matCenter === 'KSV Factory'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-slate-700'
                }`}
              >
                🏭 KSV Factory
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleClear}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Clear
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={(e) => handleFormSubmit(e, false)}
            className={`flex-1 sm:flex-none px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold rounded-xl flex items-center justify-center gap-1.5 shadow-lg shadow-blue-600/30 active:scale-95 transition-all cursor-pointer ${
              isSubmitting ? 'opacity-70 cursor-not-allowed' : ''
            }`}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Saving...
              </>
            ) : (
              <>
                <Save className="w-4 h-4" /> Save Invoice
              </>
            )}
          </button>
        </div>
      </div>

      {/* 1. Header Information (Company, Party, Date, Invoice No) */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* Company / Seller */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-[11px] font-bold text-slate-500 uppercase">
                {invoiceType === 'PURCHASE' ? 'Our Firm (Buyer) *' : 'Company (Seller) *'}
              </label>
              <button
                type="button"
                onClick={onOpenCompanyModal}
                className="text-[10px] text-blue-600 font-bold hover:underline"
              >
                + New
              </button>
            </div>
            <select
              value={selectedCompanyId}
              onChange={(e) => setSelectedCompanyId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 outline-none focus:border-blue-600 cursor-pointer"
            >
              {(companies.filter((c) => c.name.toUpperCase().includes('KIYAVA') || c.isDefault).length > 0
                ? companies.filter((c) => c.name.toUpperCase().includes('KIYAVA') || c.isDefault)
                : companies
              ).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (GST: {c.gstin})
                </option>
              ))}
            </select>
          </div>

          {/* Party / Buyer */}
          <div ref={partySearchRef} className="relative">
            <div className="flex justify-between items-center mb-1">
              <label className="text-[11px] font-bold text-slate-500 uppercase">
                {invoiceType === 'PURCHASE' ? 'Supplier (Seller) *' : 'Party A/c Name (Buyer) *'}
              </label>
              <button
                type="button"
                onClick={onOpenPartyModal}
                className="text-[10px] text-blue-600 font-bold hover:underline"
              >
                + New
              </button>
            </div>
            <div
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold text-slate-900 cursor-pointer flex justify-between items-center"
              onClick={() => setIsPartySearchOpen(true)}
            >
              <span className="truncate">
                {currentBuyer ? `${currentBuyer.name} (${currentBuyer.city || currentBuyer.state})` : 'Select Buyer...'}
              </span>
            </div>

            {isPartySearchOpen && (
              <div className="absolute z-50 left-0 top-full mt-1 w-full sm:w-96 bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden">
                <div className="p-2 border-b border-slate-100 bg-slate-50">
                  <input
                    type="text"
                    autoFocus
                    placeholder="Search Parties or Patients..."
                    value={partySearchQuery}
                    onChange={(e) => setPartySearchQuery(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-900 outline-none focus:border-blue-600"
                  />
                </div>
                <div className="max-h-64 overflow-y-auto custom-scrollbar p-1">
                  {/* Local Parties */}
                  <div className="px-3 py-1.5 text-[10px] font-black text-slate-400 uppercase tracking-wider bg-slate-50/50">
                    Local Parties
                  </div>
                  {parties
                    .filter(p => !p.name.toUpperCase().includes('KIYAVA'))
                    .filter(p => p.name.toLowerCase().includes(partySearchQuery.toLowerCase()) || p.phone?.includes(partySearchQuery))
                    .map(p => (
                      <div
                        key={p.id}
                        onClick={() => {
                          setSelectedPartyId(p.id)
                          setIsPartySearchOpen(false)
                          setPartySearchQuery('')
                        }}
                        className={`px-3 py-2.5 text-xs font-bold cursor-pointer rounded-lg mb-0.5 flex justify-between items-center transition-colors ${
                          selectedPartyId === p.id ? 'bg-blue-100 text-blue-800' : 'text-slate-700 hover:bg-blue-50 hover:text-blue-700'
                        }`}
                      >
                        <div>
                          <span>{p.name}</span>
                          <span className="text-slate-400 font-medium ml-1">({p.city || p.state})</span>
                        </div>
                        {selectedPartyId === p.id && (
                          <span className="text-[10px] font-black bg-blue-200 text-blue-900 px-2 py-0.5 rounded">SELECTED</span>
                        )}
                      </div>
                  ))}

                  {/* API Patients */}
                  {patientResults.length > 0 && (
                    <>
                      <div className="px-3 py-1.5 text-[10px] font-black text-slate-400 uppercase tracking-wider bg-slate-50/50 mt-1 border-t border-slate-100">
                        Patients Database
                      </div>
                      {patientResults.map(p => (
                        <div
                          key={p.uniqueId}
                          onClick={() => {
                            const newParty: PartyProfile = {
                              id: `party_patient_${p.uniqueId}`,
                              name: p.name,
                              contactPerson: p.name,
                              addressLine1: `${p.houseNumber || ''} ${p.galiNumber || ''} ${p.address || ''}`.trim() || 'Address not provided',
                              city: p.state ? '' : 'Solan',
                              state: p.state || 'Himachal Pradesh',
                              stateCode: '02',
                              pincode: p.pincode || '',
                              gstin: 'URP',
                              phone: p.whatsappNumber || p.callingNumber || '',
                              email: ''
                            }
                            if (onSaveParty) {
                              onSaveParty(newParty)
                            }
                            setSelectedPartyId(newParty.id)
                            setIsPartySearchOpen(false)
                            setPartySearchQuery('')
                          }}
                          className="px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-teal-50 hover:text-teal-700 cursor-pointer rounded-lg mb-0.5 border border-transparent hover:border-teal-100 transition-colors flex justify-between items-center"
                        >
                          <div>
                            {p.name} <span className="text-slate-400 font-medium ml-1">({p.uniqueId})</span>
                          </div>
                          <span className="text-[9px] px-1.5 py-0.5 bg-teal-100 text-teal-800 rounded">Patient</span>
                        </div>
                      ))}
                    </>
                  )}
                  {partySearchQuery && patientResults.length === 0 && (
                    <div className="px-3 py-4 text-xs text-center text-slate-500 font-medium">
                      No patients matched "{partySearchQuery}"
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Invoice No */}
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase mb-1 block">Invoice No. *</label>
            <input
              type="text"
              required
              value={invoiceNo}
              onChange={(e) => setInvoiceNo(e.target.value)}
              placeholder="e.g. 23"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 outline-none focus:border-blue-600"
            />
          </div>

          {/* Invoice Date */}
          <div>
            <label className="text-[11px] font-bold text-slate-500 uppercase mb-1 block">Date of Invoice *</label>
            <input
              type="date"
              required
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:border-blue-600"
            />
          </div>
        </div>

        {/* Transportation & Meta Row */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-slate-100 text-xs">
          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase mb-1 block">Ref. No. / PO</label>
            <input
              type="text"
              value={refNo}
              onChange={(e) => setRefNo(e.target.value)}
              placeholder="VPSF-101"
              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase mb-1 block">Transport / Courier</label>
            <input
              type="text"
              value={transport}
              onChange={(e) => setTransport(e.target.value)}
              placeholder="Chandra Mangal Tpt"
              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase mb-1 block">Vehicle No.</label>
            <input
              type="text"
              value={vehicleNo}
              onChange={(e) => setVehicleNo(e.target.value)}
              placeholder="HP-14-1234"
              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase mb-1 block">Destination Station</label>
            <input
              type="text"
              value={station}
              onChange={(e) => setStation(e.target.value)}
              placeholder="Sabathu (SOLAN)"
              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase mb-1 block">E-Way Bill No.</label>
            <input
              type="text"
              value={eWayBillNo}
              onChange={(e) => setEWayBillNo(e.target.value)}
              placeholder="751657878439"
              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-800 outline-none focus:border-blue-600"
            />
          </div>
        </div>
      </div>

      {/* 2. Tally Item Ledger Grid */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-blue-600" />
            <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider">
              Particulars (Name of Item / Goods)
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenCatalogModal}
              className="px-3 py-1 bg-amber-50 text-amber-700 hover:bg-amber-100 font-extrabold text-xs rounded-lg border border-amber-200 transition-all cursor-pointer flex items-center gap-1"
            >
              <Package className="w-3.5 h-3.5" /> + New Product
            </button>
            <button
              type="button"
              onClick={handleAddItem}
              className="px-3 py-1 bg-blue-50 text-blue-700 hover:bg-blue-100 font-extrabold text-xs rounded-lg border border-blue-200 transition-all cursor-pointer flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> + Add Row (Enter)
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="border border-slate-200 rounded-xl overflow-x-auto custom-scrollbar">
          <table className="w-full text-xs text-left border-collapse min-w-[760px]">
            <thead className="bg-slate-100 text-slate-700 font-extrabold uppercase text-[10px] border-b border-slate-200">
              <tr>
                <th className="p-2.5 text-center w-8 rounded-tl-xl">#</th>
                <th className="p-2.5 text-left">Description of Goods</th>
                <th className="p-2.5 text-center w-24">HSN/SAC</th>
                {isMaxxi && <th className="p-2.5 text-center w-36">Godown / Section</th>}
                <th className="p-2.5 text-right w-24">Quantity</th>
                <th className="p-2.5 text-center w-16">Unit</th>
                <th className="p-2.5 text-right w-24">Rate (₹)</th>
                <th className="p-2.5 text-center w-16">Tax %</th>
                <th className="p-2.5 text-right w-16">Disc %</th>
                <th className="p-2.5 text-right w-28">Amount (₹)</th>
                {isKiyavaPurchase && activeBardana > 0 && (
                  <th className="p-2.5 text-right w-40 text-amber-800 bg-amber-50/70">Bardana &amp; Taxable (₹)</th>
                )}
                <th className="p-2.5 text-center w-10 rounded-tr-xl"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-sans">
              {items.map((item, idx) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="p-2 text-center font-bold text-slate-400">{idx + 1}</td>

                  {/* Description / Autocomplete */}
                  <td className="p-2">
                      <div className="relative">
                        <input
                          type="text"
                          required
                          autoComplete="off"
                          value={item.description}
                          onFocus={(e) => {
                            const rect = e.currentTarget.getBoundingClientRect()
                            setActiveAutocomplete({
                              rowId: item.id,
                              top: rect.bottom + 4,
                              left: rect.left,
                              width: Math.max(288, rect.width)
                            })
                          }}
                          onBlur={() => {
                            setTimeout(() => {
                              setActiveAutocomplete((prev) => (prev?.rowId === item.id ? null : prev))
                            }, 150)
                          }}
                          onChange={(e) => {
                            const val = e.target.value
                            const rect = e.currentTarget.getBoundingClientRect()
                            setActiveAutocomplete({
                              rowId: item.id,
                              top: rect.bottom + 4,
                              left: rect.left,
                              width: Math.max(288, rect.width)
                            })
                            handleItemChange(item.id, 'description', val)
                            const matched = catalog.find(c => c.name.toLowerCase() === val.toLowerCase())
                            if (matched) {
                              handleSelectCatalogItem(item.id, matched.id)
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              setActiveAutocomplete(null)
                              handleAddItem()
                            }
                          }}
                          placeholder="Item / Raw Material / Herb Name"
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 focus:border-blue-600 rounded-lg text-xs font-bold text-slate-900 outline-none relative z-10"
                        />
                        {activeAutocomplete?.rowId === item.id &&
                          item.description.length > 0 &&
                          !catalog.some(c => c.name.toLowerCase() === item.description.toLowerCase()) &&
                          catalog.filter(c => c.name.toLowerCase().includes(item.description.toLowerCase())).length > 0 && (
                          <div
                            style={{
                              top: activeAutocomplete.top,
                              left: activeAutocomplete.left,
                              width: activeAutocomplete.width
                            }}
                            className="fixed z-[9999] bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden max-h-56 overflow-y-auto custom-scrollbar"
                          >
                            {catalog.filter(c => c.name.toLowerCase().includes(item.description.toLowerCase())).map(c => (
                              <div
                                key={c.id}
                                onMouseDown={(e) => {
                                  e.preventDefault()
                                  handleItemChange(item.id, 'description', c.name)
                                  handleSelectCatalogItem(item.id, c.id)
                                  setActiveAutocomplete(null)
                                }}
                                className="px-3 py-2 text-xs font-bold text-slate-700 hover:bg-blue-50 hover:text-blue-700 cursor-pointer border-b border-slate-100 last:border-0 transition-colors"
                              >
                                {c.name} {c.hsnCode && <span className="text-[10px] font-medium text-slate-400 ml-1">({c.hsnCode})</span>}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                  </td>

                  {/* HSN */}
                  <td className="p-2">
                    <input
                      type="text"
                      value={item.hsnSac}
                      onChange={(e) => handleItemChange(item.id, 'hsnSac', e.target.value)}
                      placeholder="12119011"
                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-center text-slate-800 outline-none focus:border-blue-600"
                    />
                  </td>

                  {/* Destination Godown / Section per Item (Maxxi only) */}
                  {isMaxxi && (
                    <td className="p-2 min-w-[190px]">
                      {(() => {
                        const curSec = item.godownSection || targetGodown || 'SOLAN OPD SALE'
                        const hasDesc = (item.description || '').trim().length > 0
                        const stockVal = hasDesc ? getSectionStock(item.description, curSec) : 0
                        const stockSolan = hasDesc ? getSectionStock(item.description, 'SOLAN OPD SALE') : null
                        const stockSabathu = hasDesc ? getSectionStock(item.description, 'SABATHU OPD SALE') : null
                        const stockCod = hasDesc ? getSectionStock(item.description, 'COD SALE') : null
                        const stockOnline = hasDesc ? getSectionStock(item.description, 'ONLINE SALE') : null
                        const stockCentral = hasDesc ? getSectionStock(item.description, 'CENTRAL GODOWN') : null

                        return (
                          <div>
                            <select
                              value={curSec}
                              onChange={(e) => handleItemChange(item.id, 'godownSection', e.target.value)}
                              className={`w-full px-2 py-1.5 rounded-lg text-[11px] font-bold outline-none cursor-pointer border ${hasDesc && stockVal <= 0 ? 'bg-rose-50/70 border-rose-300 text-rose-900 focus:border-rose-500' : 'bg-amber-50/60 border-amber-300 focus:border-amber-500 text-slate-900'}`}
                            >
                              <option value="SOLAN OPD SALE">
                                Solan OPD {stockSolan !== null ? (stockSolan > 0 ? `(${stockSolan} in stock)` : `(0 - Out of Stock)`) : ''}
                              </option>
                              <option value="SABATHU OPD SALE">
                                Sabathu OPD {stockSabathu !== null ? (stockSabathu > 0 ? `(${stockSabathu} in stock)` : `(0 - Out of Stock)`) : ''}
                              </option>
                              <option value="COD SALE">
                                COD Sale {stockCod !== null ? (stockCod > 0 ? `(${stockCod} in stock)` : `(0 - Out of Stock)`) : ''}
                              </option>
                              <option value="ONLINE SALE">
                                Online Sale {stockOnline !== null ? (stockOnline > 0 ? `(${stockOnline} in stock)` : `(0 - Out of Stock)`) : ''}
                              </option>
                              <option value="CENTRAL GODOWN">
                                Central Godown {stockCentral !== null ? (stockCentral > 0 ? `(${stockCentral} in stock)` : `(0 - Out of Stock)`) : ''}
                              </option>
                            </select>

                            {/* Live stock indicator / Product not in this godown warning */}
                            {hasDesc && (
                              <div className="mt-1">
                                {stockVal <= 0 ? (
                                  <div className="px-1.5 py-0.5 bg-rose-50 border border-rose-200 rounded text-[9.5px] font-bold text-rose-600 flex items-center gap-1 leading-tight animate-in fade-in">
                                    <span>⚠️ Product not in this godown (0 Stock) — Pls Add</span>
                                  </div>
                                ) : (
                                  <div className="px-1.5 py-0.5 bg-emerald-50 border border-emerald-200 rounded text-[9.5px] font-bold text-emerald-700 flex items-center gap-1 leading-tight animate-in fade-in">
                                    <span>✓ Stock in godown: {stockVal} {item.unit || 'NOS'}</span>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )
                      })()}
                    </td>
                  )}

                  {/* Quantity */}
                  <td className="p-2">
                    <input
                      type="number"
                      step="any"
                      min="0.001"
                      required
                      value={item.quantity}
                      onChange={(e) => handleItemChange(item.id, 'quantity', e.target.value)}
                      placeholder="1.000"
                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-right text-slate-900 outline-none focus:border-blue-600"
                    />
                  </td>

                  {/* Unit */}
                  <td className="p-2">
                    <input
                      list="invoice-unit-options"
                      value={item.unit}
                      onChange={(e) => handleItemChange(item.id, 'unit', e.target.value)}
                      placeholder="Unit..."
                      className="w-full px-1 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-800 outline-none"
                    />
                    <datalist id="invoice-unit-options">
                      <option value="kg" />
                      <option value="PCS" />
                      <option value="NOS" />
                      <option value="Bags" />
                      <option value="Box" />
                      <option value="Ltr" />
                      <option value="gm" />
                      <option value="Units" />
                    </datalist>
                  </td>

                  {/* Rate */}
                  <td className="p-2">
                    <input
                      type="number"
                      step="any"
                      min="0"
                      required
                      value={item.rate}
                      onChange={(e) => handleItemChange(item.id, 'rate', e.target.value)}
                      placeholder="0.00"
                      className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono font-bold text-right text-slate-900 outline-none focus:border-blue-600"
                    />
                  </td>

                  {/* Tax Rate % */}
                  <td className="p-2">
                    <select
                      value={item.taxRate}
                      onChange={(e) => handleItemChange(item.id, 'taxRate', parseFloat(e.target.value) || 0)}
                      className="w-full px-1 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-center text-slate-800 outline-none cursor-pointer"
                    >
                      <option value={0}>0%</option>
                      <option value={5}>5%</option>
                      <option value={12}>12%</option>
                      <option value={18}>18%</option>
                      <option value={28}>28%</option>
                    </select>
                  </td>

                  {/* Disc % */}
                  <td className="p-2">
                    <input
                      type="number"
                      step="any"
                      min="0"
                      max="100"
                      value={item.discountPercent}
                      onChange={(e) => handleItemChange(item.id, 'discountPercent', e.target.value)}
                      placeholder="0"
                      className="w-full px-1.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono text-right text-slate-800 outline-none focus:border-blue-600"
                    />
                  </td>

                  {/* Amount */}
                  <td className="p-2 text-right font-mono font-bold text-slate-900">
                    ₹{item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>

                  {/* Bardana & Taxable (Kiyava Purchase only when Bardana > 0) */}
                  {isKiyavaPurchase && activeBardana > 0 && (() => {
                    const bItem = bardanaCalc.itemBreakdowns.find((b) => b.itemId === item.id)
                    const share = bItem?.bardanaShare || 0
                    const taxable = bItem?.taxableValue ?? item.amount
                    return (
                      <td className="p-2 text-right font-mono bg-amber-50/40 border-l border-amber-100">
                        <div className="text-[11px] font-black text-amber-800">
                          +₹{share.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                        <div className="text-[9px] text-amber-700/80 font-semibold">
                          Taxable: ₹{taxable.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                      </td>
                    )
                  })()}

                  {/* Delete */}
                  <td className="p-2 text-center">
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded transition-colors"
                      title="Remove row"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Tally Ledger Totals & GST Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Left: Extra Charges & Notes */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider">
              Additional Charges &amp; Split
            </h3>
            {isKiyavaPurchase && (
              <span className="px-2 py-0.5 bg-amber-100 text-amber-800 border border-amber-300 rounded-md text-[10px] font-black uppercase">
                Kiyava Purchase Mode
              </span>
            )}
          </div>

          {isKiyavaPurchase && (
            <div className="p-3 bg-amber-50/90 border border-amber-200 rounded-xl space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-black text-amber-900 uppercase flex items-center gap-1.5">
                  <Scale className="w-3.5 h-3.5 text-amber-600" />
                  Bardana &amp; Majdori (₹)
                </label>
                <span className="text-[10px] font-bold text-amber-700">
                  Taxable Split by Item Value
                </span>
              </div>
              <input
                type="number"
                step="any"
                min="0"
                value={bardanaMajdori || ''}
                onChange={(e) => setBardanaMajdori(parseFloat(e.target.value) || 0)}
                placeholder="0.00 (e.g. 350.00)"
                className="w-full px-3 py-2 bg-white border border-amber-300 focus:border-amber-500 rounded-lg text-sm font-mono font-black text-right text-slate-900 outline-none"
              />
              {activeBardana > 0 && subtotal > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-[10.5px] font-semibold text-amber-800">
                    Formula: (₹{activeBardana.toFixed(2)} / ₹{subtotal.toFixed(2)}) × Item Amount → Total Taxable: <strong className="font-mono">₹{(subtotal + activeBardana).toFixed(2)}</strong>
                  </p>
                  <div className="max-h-28 overflow-y-auto custom-scrollbar space-y-1 bg-white/80 rounded-lg p-2 border border-amber-200/70">
                    {bardanaCalc.itemBreakdowns
                      .filter((b) => b.itemValue > 0)
                      .map((b, i) => (
                        <div key={b.itemId || i} className="flex items-center justify-between text-[10px] font-mono">
                          <span className="font-sans font-bold text-slate-700 truncate max-w-[140px]">
                            {b.description || `Item #${i + 1}`}
                          </span>
                          <span className="text-amber-800 font-bold">
                            +₹{b.bardanaShare.toFixed(2)} <span className="text-slate-400 font-normal">→</span> ₹{b.taxableValue.toFixed(2)}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
            <div>
              <div className="flex items-center justify-between gap-2 min-h-[24px] mb-1">
                <label className="text-[11px] font-bold text-slate-500 uppercase whitespace-nowrap">
                  Freight / Transport (₹)
                </label>
                {isKiyavaPurchase && (
                  <div className="flex items-center gap-1 shrink-0">
                    {[0, 5, 18].map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => setFreightTaxRate(rate)}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-black border cursor-pointer transition-colors ${
                          freightTaxRate === rate
                            ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                            : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                        }`}
                      >
                        {rate}%
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <input
                type="number"
                min="0"
                step="any"
                value={freightCharges}
                onChange={(e) => setFreightCharges(parseFloat(e.target.value) || 0)}
                placeholder="0.00"
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono font-bold text-right text-slate-900 outline-none focus:border-blue-500"
              />
              {isKiyavaPurchase && freightCharges > 0 && activeFreightTaxRate > 0 && (
                <p className="text-[10px] font-bold text-blue-600 mt-1 text-right">
                  + {activeFreightTaxRate}% GST on Freight: ₹{freightTaxTotal.toFixed(2)}
                </p>
              )}
            </div>
            <div>
              <div className="flex items-center min-h-[24px] mb-1">
                <label className="text-[11px] font-bold text-slate-500 uppercase">
                  Special Discount (₹)
                </label>
              </div>
              <input
                type="number"
                min="0"
                step="any"
                value={extraDiscount}
                onChange={(e) => setExtraDiscount(parseFloat(e.target.value) || 0)}
                placeholder="0.00"
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono font-bold text-right text-slate-900 outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase mb-1 block">
                Consignment Notes
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Raw Material Verified"
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-500 uppercase mb-1 block">
                Disease / Diagnosis
              </label>
              <input
                type="text"
                value={disease}
                onChange={(e) => setDisease(e.target.value)}
                placeholder="e.g. Sugar / BP"
                className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 outline-none"
              />
            </div>
          </div>
        </div>

        {/* Right: Tally Final Computation Box */}
        <div className="bg-[#0f172a] text-white rounded-2xl p-5 shadow-lg space-y-3 flex flex-col justify-between">
          <div className="space-y-2 text-xs">
            <div className="flex justify-between text-slate-300">
              <span>{activeBardana > 0 ? 'Items Purchase Value:' : 'Subtotal (Taxable Value):'}</span>
              <span className="font-mono font-bold text-white">₹{subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
            </div>

            {activeBardana > 0 && (
              <>
                <div className="flex justify-between text-amber-300">
                  <span>Add : Bardana &amp; Majdori:</span>
                  <span className="font-mono font-bold">+₹{activeBardana.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="flex justify-between text-sky-300 pt-1 border-t border-slate-800">
                  <span className="font-bold">Total Taxable Value:</span>
                  <span className="font-mono font-black">₹{(subtotal + activeBardana).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
              </>
            )}

            {isInterState ? (
              <div className="flex justify-between text-blue-300">
                <span>Add : IGST Tax:</span>
                <span className="font-mono font-bold">₹{igstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
            ) : (
              <>
                <div className="flex justify-between text-emerald-300">
                  <span>Add : CGST Tax:</span>
                  <span className="font-mono font-bold">₹{cgstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="flex justify-between text-emerald-300">
                  <span>Add : SGST Tax:</span>
                  <span className="font-mono font-bold">₹{sgstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
              </>
            )}

            {freightCharges > 0 && (
              <div className="flex justify-between text-amber-300">
                <span>
                  Add : Freight Charges{isKiyavaPurchase && activeFreightTaxRate > 0 ? ` (GST ${activeFreightTaxRate}%)` : ''}:
                </span>
                <span className="font-mono font-bold">+₹{freightCharges.toFixed(2)}</span>
              </div>
            )}

            {extraDiscount > 0 && (
              <div className="flex justify-between text-rose-300">
                <span>Less : Discount:</span>
                <span className="font-mono font-bold">-₹{extraDiscount.toFixed(2)}</span>
              </div>
            )}

            <div className="flex justify-between text-slate-400 text-[11px]">
              <span>Round Off:</span>
              <span className="font-mono">{roundOff < 0 ? `(-) ₹${Math.abs(roundOff).toFixed(2)}` : `(+) ₹${roundOff.toFixed(2)}`}</span>
            </div>

            <div className="pt-2 border-t border-slate-700 flex justify-between items-baseline">
              <span className="font-black uppercase tracking-wider text-xs">Grand Total:</span>
              <span className="text-2xl font-black font-mono text-emerald-400">
                ₹ {roundedGrandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>
            <p className="text-[10px] text-slate-300 italic font-serif leading-tight">
              {amountInWords}
            </p>
          </div>

          <div className="pt-2 flex gap-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className={`w-full py-3 bg-blue-600 hover:bg-blue-500 text-white font-extrabold text-sm rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20 active:scale-95 transition-all cursor-pointer ${
                isSubmitting ? 'opacity-70 cursor-not-allowed' : ''
              }`}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" /> Saving Invoice...
                </>
              ) : (
                <>
                  <Save className="w-5 h-5" /> Save Invoice
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* 4. Tally GST - Tax Analysis Preview (Only in Kiyava Purchase when Bardana or items present) */}
      {isKiyavaPurchase && items.some((it) => (Number(it.amount) || 0) > 0) && (
        <div className="bg-white rounded-2xl border border-amber-200 shadow-sm overflow-hidden">
          <button
            type="button"
            onClick={() => setShowTaxAnalysis((v) => !v)}
            className="w-full px-5 py-3 bg-amber-50/70 hover:bg-amber-50 flex items-center justify-between text-left cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-2">
              <Scale className="w-4 h-4 text-amber-600" />
              <span className="text-xs font-black text-slate-800 uppercase tracking-wider">
                GST - Tax Analysis (Bardana &amp; Majdori Proportional Allocation)
              </span>
              {activeBardana > 0 && (
                <span className="px-2 py-0.5 bg-amber-200 text-amber-900 rounded text-[10px] font-black font-mono">
                  +₹{activeBardana.toFixed(2)} Split
                </span>
              )}
            </div>
            {showTaxAnalysis ? (
              <ChevronUp className="w-4 h-4 text-slate-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            )}
          </button>

          {showTaxAnalysis && (
            <div className="p-4 border-t border-amber-100">
              <TallyTaxAnalysisTable
                supplierState={currentBuyer?.state}
                placeOfSupply={currentCompany?.state}
                isInterState={isInterState}
                breakdown={bardanaCalc}
                compact={false}
              />
            </div>
          )}
        </div>
      )}
    </form>
  )
}
