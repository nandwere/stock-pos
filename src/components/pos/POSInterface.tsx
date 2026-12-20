// components/pos/POSInterfaceWithState.tsx
'use client';

import { useMemo, useState } from 'react';
import {
  Search,
  Trash2,
  Plus,
  Minus,
  ShoppingCart,
  CreditCard,
  Banknote,
  Smartphone,
  Receipt,
  X,
  Loader2,
  FileText,
  Save
} from 'lucide-react';
import { useDraftSales, useSaveDraft, useDeleteDraft } from '@/lib/hooks/use-draft-sales';

import { usePOSStore } from '@/lib/stores/pos-store';
import { useProducts } from '@/lib/hooks/use-products';
import { useCreateSale } from '@/lib/hooks/use-sales';
import { formatCurrency } from '@/lib/stock-calculations';
import { effectiveBagPrice, packSaving } from '@/lib/pack-pricing';
import { Product } from '@/types';
import { StoreSwitcher, useResolvedStore } from '../StoreSwitcher';
import { PaymentModal } from './PaymentModal';

export function POSInterface() {
  const [showCart, setShowCart] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [completedSale, setCompletedSale] = useState<{ id: string; saleNumber: string; total: number } | null>(null);
  const { storeId } = useResolvedStore();
  // Zustand store
  const cart = usePOSStore(state => state.cart);
  const addToCart = usePOSStore(state => state.addToCart);
  const removeFromCart = usePOSStore(state => state.removeFromCart);
  const updateQuantity = usePOSStore(state => state.updateQuantity);
  const clearCart = usePOSStore(state => state.clearCart);
  const getCartTotal = usePOSStore(state => state.getCartTotal);

  const [showDrafts, setShowDrafts] = useState(false);
  const [showSaveDraft, setShowSaveDraft] = useState(false);
  const draftId = usePOSStore(state => state.draftId);
  const loadDraft = usePOSStore(state => state.loadDraft);
  const { data: drafts = [] } = useDraftSales();
  const saveDraft = useSaveDraft();
  const deleteDraft = useDeleteDraft();

  // React Query
  const { data: products = [], isLoading, error } = useProducts({
    q: searchQuery.trim() || undefined,
    storeId: storeId ?? undefined,
  }) as { data: Product[]; isLoading: boolean; error: any };

  const createSale = useCreateSale();

  // 👇 Client-side fallback filter — covers cases where the API
  //    doesn't support 'q', or for instant feedback before debounce
  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products;
    return products.filter(p =>
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      (p.barcode ?? '').toLowerCase().includes(q)
    );
  }, [products, searchQuery]);

  const totals = getCartTotal();

  const cartPayload = () =>
    cart.map(item => ({
      productId: item.productId,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
    }));

  const handleSaveDraft = async (meta: { customerName?: string; notes?: string }) => {
    try {
      await saveDraft.mutateAsync({ id: draftId ?? undefined, items: cartPayload(), ...meta });
      setShowSaveDraft(false);
      setShowCart(false);
      clearCart();
    } catch (e: any) {
      alert(e.message || 'Failed to save draft');
    }
  };

  const handleResumeDraft = (draft: any) => {
    if (cart.length > 0 && !confirm('Replace the current cart with this draft?')) return;
    loadDraft(draft);
    setShowDrafts(false);
  };

  const handleDeleteDraft = async (id: string) => {
    if (!confirm('Delete this draft?')) return;
    try {
      await deleteDraft.mutateAsync(id);
      if (id === draftId) clearCart();
    } catch (e: any) {
      alert(e.message || 'Failed to delete draft');
    }
  };

  const handleCompleteSale = async (paymentData: any) => {
    try {
      const saleData = {
        items: cart.map(item => ({
          productId: item.productId,
          quantity: item.quantity,
          unitPrice: Number(item.unitPrice),
        })),
        ...paymentData,
        storeId: storeId ?? undefined,
        paymentMethod: paymentData.paymentMethod,
        customerName: paymentData.customerName,
        discount: totals.discount,
        tax: totals.tax,
        draftId: draftId ?? undefined,
      };

      // Show success message
      const sale = await createSale.mutateAsync(saleData);
      setShowPaymentModal(false);
      clearCart();
      setCompletedSale({ id: sale.id, saleNumber: sale.saleNumber, total: Number(sale.total) });
    } catch (error) {
      console.error('Sale failed:', error);
      // surface the server's reason (e.g. an M-Pesa payment that was already used) instead of a generic message
      alert((error as Error)?.message && (error as Error).message !== 'Failed to create sale'
        ? (error as Error).message : 'Failed to complete sale. Please try again.');
    }
  };

  if (isLoading || !storeId) return <div className="flex justify-center py-20"><Loader2 className="w-8 h-8 text-blue-600 animate-spin" /></div>;


  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-gray-100">
      {/* Left Side - Products */}
      <div className="flex-1 flex flex-col">
        {/* Search Bar */}
        <div className="bg-white p-4 border-b">
          <div className="flex items-stretch gap-3">
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 pointer-events-none" />
              <input
                type="text"
                placeholder="Search products by name, SKU, or barcode..."
                className="w-full h-full pl-10 pr-10 py-3 text-gray-900 placeholder-gray-400 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                autoFocus
              />

              {/* 👇 Clear button — instant reset */}
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  aria-label="Clear search"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowDrafts(true)}
              className="relative shrink-0 flex items-center justify-center gap-2 px-4 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 font-medium"
            >
              <FileText className="w-5 h-5" />
              <span className="hidden sm:inline">Drafts</span>
              {drafts.length > 0 && (
                <span className="absolute -top-2 -right-2 bg-blue-600 text-white text-xs rounded-full min-w-5 h-5 px-1 flex items-center justify-center">
                  {drafts.length}
                </span>
              )}
            </button>

            <StoreSwitcher
              confirmSwitch={() => cart.length === 0 || confirm('Switching store clears the cart. Continue?')}
              onSwitched={clearCart}
            />
          </div>
          {/* 👇 Live result count feedback */}
          {searchQuery.trim() && (
            <p className="text-xs text-gray-500 mt-2 pl-1">
              {filteredProducts.length === 0
                ? 'No products match your search'
                : `${filteredProducts.length} product${filteredProducts.length !== 1 ? 's' : ''} found`}
            </p>
          )}
        </div>

        {/* Products Grid */}
        <div className="flex-1 flex flex-col min-w-0">
          {isLoading ? (
            <div className="flex items-center justify-center h-full">
              <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
            </div>
          ) : error ? (
            <div className="flex items-center justify-center h-full">
              <p className="text-red-600">Error loading products</p>
            </div>
          ) : products.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <p className="text-gray-500">No products found</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {products.map((product: any) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onAddToCart={addToCart}
                />
              ))}
            </div>
          )}
        </div>
      </div>
      <button
        onClick={() => setShowCart(true)}
        className="fixed bottom-4 right-4 md:hidden bg-blue-600 text-white p-4 rounded-full shadow-lg z-50"
      >
        <ShoppingCart className="w-6 h-6" />
      </button>

      {/* Right Side - Cart */}
      <div className="hidden md:flex w-96 bg-white border-l flex-col">
        {/* Cart Header */}
        <div className="p-4 border-b">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-lg font-bold text-gray-900">Current Sale</h2>
            {cart.length > 0 && (
              <button
                onClick={clearCart}
                className="text-sm text-red-600 hover:text-red-700 font-medium"
              >
                Clear All
              </button>
            )}
          </div>
          <div className="flex items-center gap-2 text-sm text-gray-600">
            <ShoppingCart className="w-4 h-4" />
            <span>{cart.length} items</span>
          </div>
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {cart.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-gray-400">
              <ShoppingCart className="w-16 h-16 mb-2" />
              <p className="text-sm">Cart is empty</p>
              <p className="text-xs">Add products to start a sale</p>
            </div>
          ) : (
            cart.map(item => (
              <CartItemCard
                key={item.id}
                item={item}
                onUpdateQuantity={updateQuantity}
                onRemove={removeFromCart}
              />
            ))
          )}
        </div>

        {/* Cart Summary */}
        {cart.length > 0 && (
          <div className="border-t p-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Subtotal</span>
              <span className="font-semibold">{formatCurrency(totals.subtotal)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Tax</span>
              <span className="font-semibold">{formatCurrency(totals.tax)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Discount</span>
              <span className="font-semibold text-red-600">
                -{formatCurrency(totals.discount)}
              </span>
            </div>
            <div className="border-t pt-2 flex justify-between">
              <span className="font-bold text-lg">Total</span>
              <span className="font-bold text-xl text-blue-600">
                {formatCurrency(totals.total)}
              </span>
            </div>

            <button
              onClick={() => setShowPaymentModal(true)}
              disabled={createSale.isPending}
              className="w-full mt-4 bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition-colors flex items-center justify-center gap-2 disabled:bg-gray-400"
            >
              {createSale.isPending ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <CreditCard className="w-5 h-5" />
                  Proceed to Payment
                </>
              )}
            </button>
            <button
              onClick={() => setShowSaveDraft(true)}
              disabled={createSale.isPending || saveDraft.isPending}
              className="w-full mt-2 border border-gray-300 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-50 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Save className="w-5 h-5" />
              {draftId ? 'Update Draft' : 'Save as Draft'}
            </button>
          </div>
        )}
      </div>
      {showCart && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          {/* Overlay */}
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setShowCart(false)}
          />

          {/* Drawer */}
          <div className="absolute bottom-0 left-0 right-0 bg-white rounded-t-xl max-h-[80vh] flex flex-col">
            {/* Header */}
            <div className="p-4 border-b flex justify-between items-center">
              <h2 className="font-bold">Cart</h2>
              <button onClick={() => setShowCart(false)}>
                <X />
              </button>
            </div>

            {/* Cart content (reuse your existing JSX) */}
            <div className="flex-1 overflow-y-auto p-4">
              {/* cart items */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {cart.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-gray-400">
                    <ShoppingCart className="w-16 h-16 mb-2" />
                    <p className="text-sm">Cart is empty</p>
                    <p className="text-xs">Add products to start a sale</p>
                  </div>
                ) : (
                  cart.map(item => (
                    <CartItemCard
                      key={item.id}
                      item={item}
                      onUpdateQuantity={updateQuantity}
                      onRemove={removeFromCart}
                    />
                  ))
                )}
              </div>
            </div>

            {/* Summary */}
            <div className="border-t p-4">
              {/* totals + button */}
              {cart.length > 0 && (
                <div className="border-t p-4 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Subtotal</span>
                    <span className="font-semibold">{formatCurrency(totals.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Tax</span>
                    <span className="font-semibold">{formatCurrency(totals.tax)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Discount</span>
                    <span className="font-semibold text-red-600">
                      -{formatCurrency(totals.discount)}
                    </span>
                  </div>
                  <div className="border-t pt-2 flex justify-between">
                    <span className="font-bold text-lg">Total</span>
                    <span className="font-bold text-xl text-blue-600">
                      {formatCurrency(totals.total)}
                    </span>
                  </div>

                  <button
                    onClick={() => setShowPaymentModal(true)}
                    disabled={createSale.isPending}
                    className="w-full mt-4 bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition-colors flex items-center justify-center gap-2 disabled:bg-gray-400"
                  >
                    {createSale.isPending ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Processing...
                      </>
                    ) : (
                      <>
                        <CreditCard className="w-5 h-5" />
                        Proceed to Payment
                      </>
                    )}
                  </button>
                  <button
                    onClick={() => setShowSaveDraft(true)}
                    disabled={createSale.isPending || saveDraft.isPending}
                    className="w-full mt-2 border border-gray-300 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-50 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <Save className="w-5 h-5" />
                    {draftId ? 'Update Draft' : 'Save as Draft'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {completedSale && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-sm p-6 text-center text-gray-900">
            <div className="text-green-600 text-lg font-bold mb-1">Sale completed</div>
            <div className="text-sm text-gray-500">{completedSale.saleNumber}</div>
            <div className="text-3xl font-bold my-3">{formatCurrency(completedSale.total)}</div>
            <div className="grid grid-cols-2 gap-2 mb-2">
              <button
                onClick={() => window.open(`/receipt/${completedSale.id}?autoprint=1`, 'receipt', 'width=420,height=720')}
                className="py-3 bg-blue-600 text-white rounded-lg font-semibold"
              >
                Print receipt
              </button>
              <a
                href={`/api/sales/${completedSale.id}/receipt/pdf`}
                className="py-3 border rounded-lg font-semibold flex items-center justify-center"
              >
                PDF
              </a>
            </div>
            <button onClick={() => setCompletedSale(null)} className="w-full py-3 text-gray-600">
              New sale
            </button>
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {showPaymentModal && (
        <PaymentModal
          total={totals.total}
          storeId={storeId}
          onClose={() => setShowPaymentModal(false)}
          onComplete={handleCompleteSale}
        />
      )}
      {showSaveDraft && (
        <SaveDraftModal
          saving={saveDraft.isPending}
          onClose={() => setShowSaveDraft(false)}
          onSave={handleSaveDraft}
        />
      )}
      {showDrafts && (
        <DraftsModal
          drafts={drafts}
          onClose={() => setShowDrafts(false)}
          onResume={handleResumeDraft}
          onDelete={handleDeleteDraft}
        />
      )}
    </div>
  );
}

// Product Card Component
function ProductCard({ product, onAddToCart }: any) {
  return (
    <button
      onClick={() => onAddToCart(product)}
      disabled={product.currentStock === 0}
      className="bg-white rounded-lg p-4 shadow hover:shadow-md transition-shadow text-left border border-gray-200 disabled:opacity-50 disabled:cursor-not-allowed"
    >
      <div className="flex flex-col h-full">
        <div className="font-semibold text-gray-900 mb-1 line-clamp-2">
          {product.name}
        </div>
        <div className="text-sm text-gray-500 mb-2">
          SKU: {product.sku}
        </div>
        <div className="mt-auto">
          <div className="text-lg font-bold text-blue-600">
            {formatCurrency(product.sellingPrice)} / {product.unit}
          </div>
          {Number(product.packSize) > 0 && !product.isService && (
            <div className="text-xs font-medium text-gray-600">
              {formatCurrency(effectiveBagPrice(product) ?? 0)} / {Number(product.packSize)} {product.unit} {product.packLabel || 'bag'}
            </div>
          )}
          <div className="text-xs text-gray-500 mt-1">
            {(Number(product.currentStock) === 0 && !product.isService) ? (
              <span className="text-red-600 font-medium">Out of Stock</span>
            ) : (Number(product.currentStock) <= Number(product.reorderLevel) && !product.isService) ? (
              <span className="text-orange-600 font-medium">
                Low: {product.currentStock} {product.unit}
              </span>
            ) : (
              <span>Stock: {product.currentStock} {product.unit}</span>
            )}
          </div>
        </div>
      </div>
    </button>
  );
}

// Cart Item Card Component
function CartItemCard({ item, onUpdateQuantity, onRemove }: any) {
  const handleQuantityChange = (newQty: number) => {
    if (newQty > item.currentStock && !item.isService) {
      alert(`Only ${item.currentStock} units available`);
      return;
    }
    onUpdateQuantity(item.productId, newQty);
  };

  return (
    <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
      <div className="flex items-start justify-between mb-2">
        <div className="flex-1 min-w-0 pr-2">
          <h3 className="font-medium text-gray-900 text-sm line-clamp-2">
            {item.name}
          </h3>
          <p className="text-xs text-gray-500 mt-0.5">
            {formatCurrency(item.unitPrice)} / {item.unit}
          </p>
          {(() => {
            const saved = packSaving(item.quantity, Number(item.unitPrice), { sellingPrice: Number(item.sellingPrice ?? item.unitPrice), packSize: item.packSize, packPrice: item.packPrice });
            return saved > 0 ? (
              <p className="text-xs text-emerald-600 mt-0.5">Bag price applied: saves {formatCurrency(saved)}</p>
            ) : null;
          })()}
        </div>
        <button
          onClick={() => onRemove(item.productId)}
          className="text-red-500 hover:text-red-700 p-1"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => handleQuantityChange(item.quantity - (item.isService ? 1 : 0.250))}
            className="w-7 h-7 rounded bg-gray-200 hover:bg-gray-300 flex items-center justify-center"
          >
            <Minus className="w-4 text-gray-900 h-4" />
          </button>
          <input
            type="number"
            value={item.quantity}
            onChange={(e) => handleQuantityChange(parseFloat(e.target.value) || 0.250)}
            className="w-16 text-center text-gray-900 placeholder-gray-400 border border-gray-300 rounded px-2 py-1 text-sm"
            min="0.250"
            max={item.currentStock}
          />
          <button
            onClick={() => handleQuantityChange(item.quantity + (item.isService ? 1 : 0.250))}
            className="w-7 h-7 rounded bg-gray-200 text-gray-900 hover:bg-gray-300 flex items-center justify-center"
          >
            <Plus className="w-4 h-4" />
          </button>
          {Number(item.packSize) > 0 && (
            <button
              onClick={() => handleQuantityChange(item.quantity + Number(item.packSize))}
              className="h-7 px-2 rounded bg-emerald-100 text-emerald-700 hover:bg-emerald-200 text-xs font-medium"
            >
              +{Number(item.packSize)} {item.unit}
            </button>
          )}
        </div>
        <div className="font-bold text-gray-900">
          {formatCurrency(item.subtotal)}
        </div>
      </div>
    </div>
  );
}
// Payment Modal Component
// function PaymentModal({ total, onClose, onComplete }: any) {
//   const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'CREDIT' | 'MOBILE_MONEY'>('CASH');
//   const [amountPaid, setAmountPaid] = useState(total.toString());
//   const [customerName, setCustomerName] = useState('');
//   const [customerPhone, setCustomerPhone] = useState('');
//   const [dueDate, setDueDate] = useState('');
//   const [submitting, setSubmitting] = useState(false);  // ← guard
//   const isCredit = paymentMethod === 'CREDIT';

//   // Basic phone sanity check — adjust regex to your market (this is loose E.164-ish)
//   const phoneValid = /^\+?\d{7,15}$/.test(customerPhone.trim());

//   const creditFieldsValid =
//     !isCredit || (customerName.trim().length > 0 && phoneValid && dueDate.length > 0);

//   // For credit sales, amount paid can legitimately be 0 (nothing paid up front)
//   const amountValid = isCredit
//     ? parseFloat(amountPaid || '0') >= 0
//     : parseFloat(amountPaid || '0') >= total;

//   const change = Math.max(0, parseFloat(amountPaid || '0') - total);
//   const canComplete = amountValid && creditFieldsValid && !submitting;

//   const handleComplete = async () => {
//     // Hard-block any second invocation while the first is in-flight
//     if (submitting) return;
//     setSubmitting(true);

//     try {
//       await onComplete({
//         paymentMethod,
//         amountPaid: parseFloat(amountPaid),
//         change,
//         customerName: customerName || undefined,
//         ...(isCredit && {
//           customerPhone: customerPhone.trim(),
//           dueDate, // ISO date string, e.g. "2026-08-22"
//         }),
//       });
//       // onComplete is responsible for closing the modal on success.
//       // If it throws, we re-enable the button so the cashier can retry.
//     } catch {
//       setSubmitting(false);
//     }
//   };

//   return (
//     <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center text-gray-500 justify-center z-50">
//       <div className="bg-white rounded-lg shadow-xl w-full max-w-md">
//         <div className="p-6 border-b flex items-center justify-between">
//           <h2 className="text-xl font-bold">Payment</h2>
//           {/* Prevent closing while a submission is in-flight */}
//           <button
//             onClick={onClose}
//             disabled={submitting}
//             className="text-gray-500 hover:text-gray-700 disabled:opacity-40 disabled:cursor-not-allowed"
//           >
//             <X className="w-6 h-6" />
//           </button>
//         </div>

//         <div className="p-6 space-y-6">
//           <div className="text-center py-4 bg-blue-50 rounded-lg">
//             <div className="text-sm text-gray-600 mb-1">Amount Due</div>
//             <div className="text-3xl font-bold text-blue-600">
//               {formatCurrency(total)}
//             </div>
//           </div>

//           <div>
//             <label className="block text-sm font-medium text-gray-700 mb-2">
//               Payment Method
//             </label>
//             <div className="grid grid-cols-3 gap-2">
//               {[
//                 { value: 'CASH', icon: Banknote, label: 'Cash' },
//                 { value: 'CREDIT', icon: CreditCard, label: 'Credit' },
//                 { value: 'MOBILE_MONEY', icon: Smartphone, label: 'M-Pesa' },
//               ].map(({ value, icon: Icon, label }) => (
//                 <button
//                   key={value}
//                   onClick={() => !submitting && setPaymentMethod(value as any)}
//                   disabled={submitting}
//                   className={`p-3 border rounded-lg flex flex-col items-center gap-2 transition-colors disabled:opacity-50 ${paymentMethod === value
//                     ? 'border-blue-600 bg-blue-50'
//                     : 'border-gray-300 hover:border-gray-400'
//                     }`}
//                 >
//                   <Icon className="w-6 h-6" />
//                   <span className="text-sm font-medium">{label}</span>
//                 </button>
//               ))}
//             </div>
//           </div>

//           <div>
//             <label className="block text-sm font-medium text-gray-700 mb-2">
//               Amount Paid {isCredit && <span className="text-gray-400 font-normal">(deposit, optional)</span>}
//             </label>
//             <input
//               type="number"
//               value={amountPaid}
//               onChange={(e) => setAmountPaid(e.target.value)}
//               disabled={submitting}
//               className="w-full px-4 py-3 border border-gray-300 rounded-lg text-lg font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
//               step="0.01"
//               min={0}
//               max={isCredit ? total : undefined}
//             />
//           </div>

//           {change > 0 && !isCredit && (
//             <div className="bg-green-50 p-4 rounded-lg">
//               <div className="text-sm text-gray-600 mb-1">Change</div>
//               <div className="text-2xl font-bold text-green-600">
//                 {formatCurrency(change)}
//               </div>
//             </div>
//           )}

//           {isCredit && (
//             <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 space-y-4">
//               <div className="text-sm font-semibold text-amber-800">
//                 Credit sale — customer details required
//               </div>

//               <div>
//                 <label className="block text-sm font-medium text-gray-700 mb-2">
//                   Customer Name <span className="text-red-500">*</span>
//                 </label>
//                 <input
//                   type="text"
//                   value={customerName}
//                   onChange={(e) => setCustomerName(e.target.value)}
//                   disabled={submitting}
//                   className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
//                   placeholder="Full name"
//                 />
//               </div>

//               <div>
//                 <label className="block text-sm font-medium text-gray-700 mb-2">
//                   Phone Number <span className="text-red-500">*</span>
//                 </label>
//                 <input
//                   type="tel"
//                   value={customerPhone}
//                   onChange={(e) => setCustomerPhone(e.target.value)}
//                   disabled={submitting}
//                   className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50 ${customerPhone && !phoneValid ? 'border-red-400' : 'border-gray-300'
//                     }`}
//                   placeholder="+254 7XX XXX XXX"
//                 />
//                 {customerPhone && !phoneValid && (
//                   <p className="text-xs text-red-500 mt-1">Enter a valid phone number</p>
//                 )}
//               </div>

//               <div>
//                 <label className="block text-sm font-medium text-gray-700 mb-2">
//                   Repayment Due Date <span className="text-red-500">*</span>
//                 </label>
//                 <input
//                   type="date"
//                   value={dueDate}
//                   onChange={(e) => setDueDate(e.target.value)}
//                   disabled={submitting}
//                   min={new Date().toISOString().split('T')[0]}
//                   className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
//                 />
//               </div>
//             </div>
//           )}

//           {!isCredit && (
//             <div>
//               <label className="block text-sm font-medium text-gray-700 mb-2">
//                 Customer Name (Optional)
//               </label>
//               <input
//                 type="text"
//                 value={customerName}
//                 onChange={(e) => setCustomerName(e.target.value)}
//                 disabled={submitting}
//                 className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-50"
//                 placeholder="Enter customer name"
//               />
//             </div>
//           )}
//         </div>

//         <div className="p-6 border-t flex gap-3">
//           <button
//             onClick={onClose}
//             disabled={submitting}
//             className="flex-1 px-4 py-3 border border-gray-300 rounded-lg font-semibold hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
//           >
//             Cancel
//           </button>
//           <button
//             onClick={handleComplete}
//             disabled={!canComplete}
//             className="flex-1 px-4 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center justify-center gap-2"
//           >
//             {submitting ? (
//               <>
//                 <svg className="animate-spin w-5 h-5" viewBox="0 0 24 24" fill="none">
//                   <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
//                   <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
//                 </svg>
//                 Processing…
//               </>
//             ) : (
//               <>
//                 <Receipt className="w-5 h-5" />
//                 Complete Sale
//               </>
//             )}
//           </button>
//         </div>
//       </div>
//     </div>
//   );
// }

function SaveDraftModal({ onClose, onSave, saving }: any) {
  const [customerName, setCustomerName] = useState('');
  const [notes, setNotes] = useState('');

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md text-gray-900">
        <div className="p-6 border-b flex items-center justify-between">
          <h2 className="text-xl font-bold">Save as Draft</h2>
          <button onClick={onClose} disabled={saving}><X className="w-6 h-6" /></button>
        </div>
        <div className="p-6 space-y-4">
          <input
            value={customerName}
            onChange={e => setCustomerName(e.target.value)}
            placeholder="Customer name or label (optional)"
            className="w-full px-4 py-2 border border-gray-300 rounded-lg"
          />
          <textarea
            value={notes}
            onChange={e => setNotes(e.target.value)}
            placeholder="Notes (optional)"
            rows={3}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg"
          />
          <p className="text-xs text-gray-500">Drafts don't reserve or deduct stock.</p>
        </div>
        <div className="p-6 border-t flex gap-3">
          <button onClick={onClose} disabled={saving}
            className="flex-1 px-4 py-3 border border-gray-300 rounded-lg font-semibold">Cancel</button>
          <button
            onClick={() => onSave({ customerName: customerName || undefined, notes: notes || undefined })}
            disabled={saving}
            className="flex-1 px-4 py-3 bg-blue-600 text-white rounded-lg font-semibold disabled:bg-gray-300"
          >
            {saving ? 'Saving…' : 'Save Draft'}
          </button>
        </div>
      </div>
    </div>
  );
}

function DraftsModal({ drafts, onClose, onResume, onDelete }: any) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-lg max-h-[85vh] flex flex-col text-gray-900">
        <div className="p-6 border-b flex items-center justify-between">
          <h2 className="text-xl font-bold">Draft Sales ({drafts.length})</h2>
          <button onClick={onClose}><X className="w-6 h-6" /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {drafts.length === 0 ? (
            <p className="text-center text-gray-500 py-8">No drafts saved</p>
          ) : (
            drafts.map((d: any) => (
              <div key={d.id} className="border border-gray-200 rounded-lg p-3">
                <div className="flex justify-between items-start">
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{d.customerName || d.draftNumber}</div>
                    <div className="text-xs text-gray-500">
                      {d.items.length} item{d.items.length !== 1 ? 's' : ''} ·{' '}
                      {new Date(d.updatedAt).toLocaleString()} · {d.user?.name}
                    </div>
                    {d.notes && <div className="text-xs text-gray-600 mt-1 line-clamp-2">{d.notes}</div>}
                  </div>
                  <div className="font-bold text-blue-600 pl-2">{formatCurrency(Number(d.total))}</div>
                </div>
                <div className="flex gap-2 mt-3">
                  <button onClick={() => onResume(d)}
                    className="flex-1 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700">
                    Resume
                  </button>
                  <button onClick={() => onDelete(d.id)}
                    className="px-3 py-2 border border-red-200 text-red-600 rounded-lg hover:bg-red-50">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}