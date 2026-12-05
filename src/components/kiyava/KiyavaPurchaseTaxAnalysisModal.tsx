"use client"

import React from 'react'
import { KiyavaInvoice } from '@/types/kiyavaBilling'
import { BardanaCalculationResult, calculateBardanaBreakdown, getInvoiceBardanaAmount } from '@/lib/kiyavaBardana'
import { X, Receipt, Scale } from 'lucide-react'

interface TallyTaxAnalysisTableProps {
  supplierState?: string
  placeOfSupply?: string
  isInterState: boolean
  breakdown: BardanaCalculationResult
  compact?: boolean
}

const fmt = (n: number) =>
  Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/**
 * Reusable TallyPrime-style GST - Tax Analysis table showing per-item
 * Item Value + proportionate Bardana & Majdori + GST breakdown.
 */
export function TallyTaxAnalysisTable({
  supplierState,
  placeOfSupply,
  isInterState,
  breakdown,
  compact = false
}: TallyTaxAnalysisTableProps) {
  const { itemsSubtotal, bardanaTotal, totalTaxableValue, itemBreakdowns, totalTaxAmount } = breakdown

  return (
    <div className="bg-white border border-slate-300 rounded-xl overflow-hidden shadow-xs text-slate-900 font-sans">
      {/* Tally Window Header */}
      <div className="bg-[#2b579a] text-white px-4 py-1.5 flex items-center justify-between text-[11px] font-bold tracking-wide">
        <span>Tax Analysis</span>
        <span className="uppercase tracking-wider">KIYAVA — GST Tax Analysis</span>
        <span>{isInterState ? 'IGST (Interstate)' : 'CGST + SGST (Local)'}</span>
      </div>

      {/* Document Title */}
      <div className="text-center py-1.5 border-b border-slate-200 bg-slate-50/70">
        <h4 className="text-xs font-black text-slate-900 underline tracking-wide">GST - Tax Analysis</h4>
      </div>

      {/* Party Details & Place of Supply */}
      {!compact && (
        <div className="px-4 py-2.5 border-b border-slate-300 bg-white text-[11px] grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="space-y-0.5">
            <div className="font-bold underline text-slate-800">Party Details :</div>
            <div className="grid grid-cols-[120px_1fr] gap-1">
              <span className="text-slate-600">State</span>
              <span className="font-bold">: {supplierState || '—'}</span>
            </div>
            <div className="grid grid-cols-[120px_1fr] gap-1">
              <span className="text-slate-600">Registration Type</span>
              <span className="font-bold">: Regular</span>
            </div>
          </div>
          <div className="flex sm:items-end justify-start sm:justify-end">
            <div className="grid grid-cols-[110px_1fr] gap-1">
              <span className="text-slate-600">Place of Supply</span>
              <span className="font-bold">: {placeOfSupply || 'Himachal Pradesh'}</span>
            </div>
          </div>
        </div>
      )}

      {/* Breakdown Table */}
      <div className="overflow-x-auto custom-scrollbar">
        <table className="w-full text-[11px] border-collapse min-w-[680px]">
          <thead>
            <tr className="border-b-2 border-slate-400 bg-slate-50 text-slate-800 font-bold">
              <th className="py-2 px-3 text-left">Particulars</th>
              <th className="py-2 px-2 text-center w-24">HSN/SAC</th>
              <th className="py-2 px-3 text-right w-32">Taxable Value</th>
              <th className="py-2 px-2 text-center w-20">Tax rate</th>
              <th className="py-2 px-3 text-right w-32">Duty/Tax Value</th>
            </tr>
          </thead>
          <tbody>
            {/* Purchase Nature Group Header */}
            <tr className="bg-slate-100/70 font-black text-slate-900 border-b border-slate-200">
              <td className="py-2 px-3" colSpan={2}>
                {isInterState ? 'Interstate Purchase - Taxable' : 'Local Purchase - Taxable'}
                <span className="ml-2 text-[10px] font-semibold text-slate-500">
                  (Items: ₹{fmt(itemsSubtotal)} + Bardana &amp; Majdori: ₹{fmt(bardanaTotal)})
                </span>
              </td>
              <td className="py-2 px-3 text-right font-mono">{fmt(totalTaxableValue)}</td>
              <td className="py-2 px-2"></td>
              <td className="py-2 px-3 text-right font-mono">{fmt(totalTaxAmount)}</td>
            </tr>

            {itemBreakdowns.map((item, idx) => (
              <React.Fragment key={item.itemId || idx}>
                {/* Item Header Row */}
                <tr className="border-t border-slate-200 bg-white">
                  <td className="pt-2 pb-0.5 px-3 pl-6 font-bold italic text-slate-900">
                    {item.description || `Item #${idx + 1}`}
                  </td>
                  <td className="pt-2 pb-0.5 px-2 text-center font-mono italic text-slate-700">
                    {item.hsnSac}
                  </td>
                  <td className="pt-2 pb-0.5 px-3 text-right font-mono italic font-bold text-slate-900">
                    {fmt(item.taxableValue)}
                  </td>
                  <td className="pt-2 pb-0.5 px-2"></td>
                  <td className="pt-2 pb-0.5 px-3 text-right font-mono italic font-bold text-slate-900">
                    {fmt(item.totalTaxAmount)}
                  </td>
                </tr>

                {/* Source Lines */}
                <tr className="text-[10px] italic text-slate-500 bg-white">
                  <td className="py-0 px-3 pl-10" colSpan={5}>
                    (Source of GST Rate Details : Stock Item - {item.description || 'Item'})
                  </td>
                </tr>
                <tr className="text-[10px] italic text-slate-500 bg-white">
                  <td className="py-0 px-3 pl-10" colSpan={5}>
                    (Source of HSN/SAC Details : Stock Item - {item.description || 'Item'})
                  </td>
                </tr>

                {/* Item Base Value */}
                <tr className="text-[10.5px] italic text-slate-800 bg-white">
                  <td className="py-0.5 px-3 pl-10" colSpan={2}>
                    <div className="flex justify-between max-w-md">
                      <span>Item Value ( Purchase Value {fmt(item.itemValue)} )</span>
                      <span className="font-mono font-semibold">{fmt(item.itemValue)}</span>
                    </div>
                  </td>
                  <td colSpan={3}></td>
                </tr>

                {/* Proportionate Bardana & Majdori Row */}
                {bardanaTotal > 0 && (
                  <tr className="text-[10.5px] italic bg-amber-300/60 text-slate-950 font-semibold">
                    <td className="py-0.5 px-3 pl-10" colSpan={2}>
                      <div className="flex justify-between max-w-md">
                        <span>Bardana &amp; Majdori {item.formulaText}</span>
                        <span className="font-mono font-bold">{fmt(item.bardanaShare)}</span>
                      </div>
                    </td>
                    <td colSpan={3}></td>
                  </tr>
                )}

                {/* Tax Duty Lines */}
                {isInterState ? (
                  <tr className="text-[10.5px] italic text-slate-800 bg-white">
                    <td className="pt-0.5 pb-2 px-3 pl-10" colSpan={3}>
                      IGST
                    </td>
                    <td className="pt-0.5 pb-2 px-2 text-center font-mono">{item.igstRate}%</td>
                    <td className="pt-0.5 pb-2 px-3 text-right font-mono">{fmt(item.igstAmount)}</td>
                  </tr>
                ) : (
                  <>
                    <tr className="text-[10.5px] italic text-slate-800 bg-white">
                      <td className="pt-0.5 pb-0 px-3 pl-10" colSpan={3}>
                        CGST
                      </td>
                      <td className="pt-0.5 pb-0 px-2 text-center font-mono">{item.cgstRate}%</td>
                      <td className="pt-0.5 pb-0 px-3 text-right font-mono">{fmt(item.cgstAmount)}</td>
                    </tr>
                    <tr className="text-[10.5px] italic text-slate-800 bg-white">
                      <td className="pt-0 pb-2 px-3 pl-10" colSpan={3}>
                        SGST
                      </td>
                      <td className="pt-0 pb-2 px-2 text-center font-mono">{item.sgstRate}%</td>
                      <td className="pt-0 pb-2 px-3 text-right font-mono">{fmt(item.sgstAmount)}</td>
                    </tr>
                  </>
                )}
              </React.Fragment>
            ))}

            {/* Grand Total Row */}
            <tr className="border-t-2 border-slate-400 bg-slate-50 font-black text-slate-900">
              <td className="py-2 px-3 text-right" colSpan={2}>
                Total
              </td>
              <td className="py-2 px-3 text-right font-mono">{fmt(totalTaxableValue)}</td>
              <td className="py-2 px-2"></td>
              <td className="py-2 px-3 text-right font-mono">{fmt(totalTaxAmount)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  )
}

interface KiyavaPurchaseTaxAnalysisModalProps {
  invoice: KiyavaInvoice | null
  onClose: () => void
}

export default function KiyavaPurchaseTaxAnalysisModal({
  invoice,
  onClose
}: KiyavaPurchaseTaxAnalysisModalProps) {
  if (!invoice) return null

  const bardanaAmount = getInvoiceBardanaAmount(invoice)
  const breakdown = calculateBardanaBreakdown(invoice.items || [], bardanaAmount, invoice.isInterState)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[92vh] overflow-hidden shadow-2xl border border-slate-200 flex flex-col">
        {/* Modal Top Bar */}
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-amber-500/20 text-amber-300 rounded-xl border border-amber-400/30">
              <Scale className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black tracking-tight flex items-center gap-2">
                Purchase GST - Tax Analysis &amp; Bardana Split
                <span className="px-2 py-0.5 bg-orange-500/20 text-orange-300 border border-orange-400/30 rounded text-[10px] font-mono">
                  #{invoice.invoiceNo}
                </span>
              </h3>
              <p className="text-[11px] text-slate-300">
                Supplier: <strong className="text-white">{invoice.buyer?.name}</strong> • Date: {invoice.invoiceDate} • Bardana &amp; Majdori: <strong className="text-amber-300">₹{fmt(bardanaAmount)}</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto custom-scrollbar space-y-4 bg-slate-50">
          {/* Quick Formula Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="bg-white p-3 rounded-xl border border-slate-200">
              <div className="text-[10px] font-black uppercase text-slate-400">Items Purchase Value</div>
              <div className="text-base font-black font-mono text-slate-900 mt-0.5">₹{fmt(breakdown.itemsSubtotal)}</div>
            </div>
            <div className="bg-amber-50 p-3 rounded-xl border border-amber-200">
              <div className="text-[10px] font-black uppercase text-amber-700">Bardana &amp; Majdori</div>
              <div className="text-base font-black font-mono text-amber-900 mt-0.5">+₹{fmt(breakdown.bardanaTotal)}</div>
            </div>
            <div className="bg-blue-50 p-3 rounded-xl border border-blue-200">
              <div className="text-[10px] font-black uppercase text-blue-700">Total Taxable Value</div>
              <div className="text-base font-black font-mono text-blue-900 mt-0.5">₹{fmt(breakdown.totalTaxableValue)}</div>
            </div>
            <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200">
              <div className="text-[10px] font-black uppercase text-emerald-700">Total GST Duty</div>
              <div className="text-base font-black font-mono text-emerald-900 mt-0.5">₹{fmt(breakdown.totalTaxAmount)}</div>
            </div>
          </div>

          <TallyTaxAnalysisTable
            supplierState={invoice.buyer?.state}
            placeOfSupply={invoice.company?.state || invoice.placeOfSupply}
            isInterState={invoice.isInterState}
            breakdown={breakdown}
          />
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-white border-t border-slate-200 flex items-center justify-between text-xs">
          <span className="text-slate-500 flex items-center gap-1.5">
            <Receipt className="w-3.5 h-3.5 text-slate-400" />
            Formula: Bardana Share = (Total Bardana / Total Item Value) × Item Value
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl cursor-pointer transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
