import React, { createContext, useContext, useState } from 'react';

const LanguageContext = createContext(null);

const translations = {
  en: {
    dashboard: 'Dashboard',
    orders: 'Orders',
    newOrder: 'Take Order',
    orderVerification: 'Order Verification',
    invoices: 'GST Invoices',
    dispatch: 'Dispatch',
    payments: 'Payments & Receivables',
    production: 'Production Floor',
    newProductionRun: 'Start Production',
    materials: 'Raw & Packaging Materials',
    inventorySummary: 'Stock Summary',
    reports: 'Auditor Reports',
    masterData: 'Master Records',
    logout: 'Sign Out',
    offlineStatus: 'Offline Mode (Saved to Device)',
    onlineStatus: 'Online (Connected)',
    syncNow: 'Sync Queue',
    batchYield: 'Yield Output',
    variance: 'Variance',
    costPerPacket: 'Cost / Packet',
    goodPackets: 'Good Packets Produced',
    damagedPouches: 'Damaged Pouches',
    flour: 'Flour',
    oil: 'Cooking Oil',
    spices: 'Spice Mix',
    pouches: 'Pouches',
    cartons: 'Cartons',
  },
  ta: {
    dashboard: 'முகப்பு பலகை',
    orders: 'ஆர்டர்கள்',
    newOrder: 'புதிய ஆர்டர் எடுக்க',
    orderVerification: 'ஆர்டர் சரிபார்ப்பு',
    invoices: 'ஜிஎஸ்டி ரசீதுகள்',
    dispatch: 'சரக்கு அனுப்புதல்',
    payments: 'பண வசூல் & நிலுவை',
    production: 'உற்பத்தி தளம்',
    newProductionRun: 'உற்பத்தி தொடங்க',
    materials: 'மூலப்பொருட்கள் & பேக்கிங்',
    inventorySummary: 'சரக்கு கையிருப்பு',
    reports: 'தணிக்கை அறிக்கைகள்',
    masterData: 'முதன்மை தரவு',
    logout: 'வெளியேறு',
    offlineStatus: 'ஆஃப்லைன் முறை (சேமிக்கப்பட்டது)',
    onlineStatus: 'இணையத்தில் உள்ளது',
    syncNow: 'இப்போதே ஒத்திசை',
    batchYield: 'உற்பத்தி மகசூல்',
    variance: 'மாறுபாடு',
    costPerPacket: 'ஒரு பாக்கெட் அடக்கவிலை',
    goodPackets: 'நல்ல பாக்கெட்டுகள்',
    damagedPouches: 'சேதமடைந்த பைகள்',
    flour: 'மாவு',
    oil: 'சமையல் எண்ணெய்',
    spices: 'மசாலா கலவை',
    pouches: 'பாக்கெட்டுகள்',
    cartons: 'அட்டைகள் (Cartons)',
  },
};

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(() => localStorage.getItem('ff_lang') || 'en');

  const toggleLanguage = () => {
    const next = lang === 'en' ? 'ta' : 'en';
    setLang(next);
    localStorage.setItem('ff_lang', next);
  };

  const t = (key) => translations[lang]?.[key] || translations.en[key] || key;

  return (
    <LanguageContext.Provider value={{ lang, toggleLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
