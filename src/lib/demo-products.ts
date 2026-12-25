export type ProductVisual = "charger" | "hub" | "powerbank" | "stand";

export type DemoProduct = {
  id: string;
  name: string;
  category: string;
  description: string;
  priceTk: number;
  visual: ProductVisual;
  featured: boolean;
};

export function formatMoney(tk: number): string {
  return `৳${new Intl.NumberFormat("en-BD", {
    maximumFractionDigits: 2,
  }).format(tk)}`;
}
