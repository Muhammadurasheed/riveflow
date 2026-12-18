"use client";

import { ArrowDownUp, Check } from "lucide-react";
import { useState } from "react";

const paymentCurrencies = [
  { code: "USD", name: "US dollar", symbol: "$", region: "United States" },
  { code: "GBP", name: "British pound", symbol: "£", region: "United Kingdom" },
  { code: "EUR", name: "Euro", symbol: "€", region: "Europe" },
  { code: "CAD", name: "Canadian dollar", symbol: "CA$", region: "Canada" },
  { code: "NGN", name: "Nigerian naira", symbol: "₦", region: "Nigeria" },
  { code: "GHS", name: "Ghanaian cedi", symbol: "GH₵", region: "Ghana" },
  { code: "KES", name: "Kenyan shilling", symbol: "KSh", region: "Kenya" },
];

const fundCurrencies = [
  { code: "NGN", name: "Nigerian naira", symbol: "₦", region: "Nigeria" },
  { code: "GHS", name: "Ghanaian cedi", symbol: "GH₵", region: "Ghana" },
  { code: "KES", name: "Kenyan shilling", symbol: "KSh", region: "Kenya" },
  { code: "USD", name: "US dollar", symbol: "$", region: "United States" },
];

export function CrossBorderPreview() {
  const [amount, setAmount] = useState("50");
  const [paymentCurrency, setPaymentCurrency] = useState("USD");
  const [fundCurrency, setFundCurrency] = useState("NGN");
  const payment = paymentCurrencies.find(({ code }) => code === paymentCurrency)!;
  const fund = fundCurrencies.find(({ code }) => code === fundCurrency)!;
  const sameCurrency = payment.code === fund.code;

  return (
    <div className="cross-border-preview glass-panel">
      <div className="fx-card">
        <label className="fx-label" htmlFor="fx-amount">Contributor pays from {payment.region}</label>
        <div className="fx-entry">
          <span className="fx-symbol" aria-hidden="true">{payment.symbol}</span>
          <input
            id="fx-amount"
            className="tabular-money"
            aria-label={`Contribution amount in ${payment.name}`}
            inputMode="decimal"
            type="number"
            min="1"
            step="any"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
          <select aria-label="Payment currency" value={paymentCurrency} onChange={(event) => setPaymentCurrency(event.target.value)}>
            {paymentCurrencies.map(({ code }) => <option key={code} value={code}>{code}</option>)}
          </select>
        </div>
      </div>
      <div className="fx-conversion" aria-hidden="true">
        <span><ArrowDownUp size={17} /></span>
        <small>{sameCurrency ? `Local contribution in ${fund.code}` : `Multi-currency support as ${payment.code} to ${fund.code} rolls out`}</small>
      </div>
      <div className="fx-card fx-card-result">
        <label className="fx-label" htmlFor="fx-fund-currency">Shared fund settles in {fund.region}</label>
        <div className="fx-entry fx-result-entry">
          <span className="fx-symbol" aria-hidden="true">{fund.symbol}</span>
          <strong>{sameCurrency ? `${payment.symbol}${amount || "0"} before charges` : "Applicable amount shown before paying"}</strong>
          <select id="fx-fund-currency" aria-label="Fund currency" value={fundCurrency} onChange={(event) => setFundCurrency(event.target.value)}>
            {fundCurrencies.map(({ code }) => <option key={code} value={code}>{code}</option>)}
          </select>
        </div>
      </div>
      <p className="fx-note"><Check size={15} /> Applicable amounts and charges appear clearly before checkout.</p>
    </div>
  );
}
