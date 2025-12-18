export const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('sv-SE', { style: 'currency', currency: 'SEK', maximumFractionDigits: 0 }).format(amount);
};

export const generateId = () => Math.random().toString(36).substr(2, 9);

export const getNetProfit = (stack: number, buyIn: number) => stack - buyIn;
