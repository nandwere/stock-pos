// lib/stores/pos-store.ts
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { lineTotal } from '@/lib/pack-pricing';

interface CartItem {
  id: string;
  productId: string;
  name: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  sellingPrice: number;
  subtotal: number;
  currentStock: number;
  unit: string;
  isService?: boolean; // Optional property to indicate if the item is a service
  packSize?: number | null;
  packPrice?: number | null;
}

// Line total with the bag price applied (only while the line is at the product's current unit price).
const priced = (item: Pick<CartItem, 'unitPrice' | 'sellingPrice' | 'packSize' | 'packPrice'>, quantity: number) =>
  lineTotal(quantity, Number(item.unitPrice), { sellingPrice: Number(item.sellingPrice ?? item.unitPrice), packSize: item.packSize, packPrice: item.packPrice });

interface POSStore {
  cart: CartItem[];
  discount: number;
  tax: number;
  customerName: string;
  draftId: string | null;
  loadDraft: (draft: any) => void;

  // Actions
  addToCart: (product: any) => void;
  removeFromCart: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  clearCart: () => void;
  setDiscount: (discount: number) => void;
  setTax: (tax: number) => void;
  setCustomerName: (name: string) => void;

  // Computed
  getCartTotal: () => {
    subtotal: number;
    tax: number;
    discount: number;
    total: number;
  };
}

export const usePOSStore = create<POSStore>()(
  persist(
    (set, get) => ({
      cart: [],
      discount: 0,
      tax: 0,
      customerName: '',
      draftId: null,
      loadDraft: (draft) =>
        set({
          draftId: draft.id,
          cart: draft.items.map((i: any) => ({
            id: i.productId,              // match whatever addToCart uses for `id`
            productId: i.productId,
            name: i.product.name,
            sku: i.product.sku,
            unit: i.product.unit,
            isService: i.product.isService,
            currentStock: Number(i.product.currentStock), // fresh stock, not a snapshot
            unitPrice: Number(i.unitPrice),               // the price agreed when drafted
            sellingPrice: Number(i.product.sellingPrice ?? i.unitPrice), // bag price only applies if these match
            packSize: i.product.packSize != null ? Number(i.product.packSize) : null,
            packPrice: i.product.packPrice != null ? Number(i.product.packPrice) : null,
            quantity: Number(i.quantity),
            subtotal: priced({ unitPrice: Number(i.unitPrice), sellingPrice: Number(i.product.sellingPrice ?? i.unitPrice), packSize: i.product.packSize != null ? Number(i.product.packSize) : null, packPrice: i.product.packPrice != null ? Number(i.product.packPrice) : null }, Number(i.quantity)),
          })),
        }),
      addToCart: (product) => {
        const { cart } = get();
        const existingItem = cart.find(item => item.productId === product.id);

        if (existingItem) {
          // Update quantity
          set({
            cart: cart.map(item =>
              item.productId === product.id
                ? {
                  ...item,
                  quantity: item.quantity + 1,
                  subtotal: priced(item, item.quantity + 1)
                }
                : item
            )
          });
        } else {
          // Add new item
          set({
            cart: [
              ...cart,
              {
                id: `cart-${Date.now()}`,
                productId: product.id,
                name: product.name,
                sku: product.sku,
                quantity: 1,
                unitPrice: product.sellingPrice,
                sellingPrice: product.sellingPrice,
                subtotal: product.sellingPrice,
                currentStock: product.currentStock,
                unit: product.unit,
                isService: product.isService,
                packSize: product.packSize != null ? Number(product.packSize) : null,
                packPrice: product.packPrice != null ? Number(product.packPrice) : null,
              }
            ]
          });
        }
      },

      removeFromCart: (productId) => {
        set(state => ({
          cart: state.cart.filter(item => item.productId !== productId)
        }));
      },

      updateQuantity: (productId, quantity) => {
        if (quantity <= 0) {
          get().removeFromCart(productId);
          return;
        }

        set(state => ({
          cart: state.cart.map(item =>
            item.productId === productId
              ? {
                ...item,
                quantity,
                subtotal: priced(item, quantity)
              }
              : item
          )
        }));
      },

      clearCart: () => {
        set({
          cart: [],
          discount: 0,
          tax: 0,
          customerName: '',
          draftId: null
        });
      },

      setDiscount: (discount) => set({ discount }),
      setTax: (tax) => set({ tax }),
      setCustomerName: (customerName) => set({ customerName }),

      getCartTotal: () => {
        const { cart, discount, tax } = get();
        const subtotal = cart.reduce((sum, item) => sum + Number(item.subtotal), 0);
        const taxAmount = subtotal * (tax / 100);
        const total = subtotal + taxAmount - discount;

        return {
          subtotal,
          tax: taxAmount,
          discount,
          total: Math.max(0, total)
        };
      }
    }),
    {
      name: 'pos-storage',
      partialize: (state) => ({
        // Only persist cart and customer name
        cart: state.cart,
        customerName: state.customerName
      })
    }
  )
);