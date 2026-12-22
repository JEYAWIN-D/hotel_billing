import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, AlertTriangle, Truck, Calendar, PackageCheck } from 'lucide-react';
import { api } from '../lib/api';

interface OrderItem {
  id: string;
  itemName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

interface Order {
  id: string;
  orderNumber: string;
  customerName: string;
  customerMobile: string;
  deliveryAddress?: string | null;
  deliveryDate: string;
  deliveryTime: string;
  orderType: string;
  priority: 'NORMAL' | 'PRE_PLANNED' | 'EMERGENCY';
  status: string;
  transportType: string;
  vehicleDetails?: string | null;
  driverName?: string | null;
  driverMobile?: string | null;
  transportCharge: number;
  totalAmount: number;
  advancePaid: number;
  balanceAmount: number;
  vesselProvided: boolean;
  vesselQuantity: number;
  vesselType?: string | null;
  vesselStatus: string;
  customerConfirmed: boolean;
  items: OrderItem[];
}

export function OrdersPage() {
  const [showModal, setShowModal] = useState(false);
  const [priorityFilter, setPriorityFilter] = useState('');

  // Form fields
  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(new Date().toISOString().slice(0, 10));
  const [deliveryTime, setDeliveryTime] = useState('12:30');
  const [priority, setPriority] = useState<'NORMAL' | 'PRE_PLANNED' | 'EMERGENCY'>('PRE_PLANNED');
  const [transportType, setTransportType] = useState('CUSTOMER_PICKUP');
  const [vehicleDetails, setVehicleDetails] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverMobile, setDriverMobile] = useState('');
  const [transportCharge, setTransportCharge] = useState('0');
  const [advancePaid, setAdvancePaid] = useState('0');
  const [vesselProvided, setVesselProvided] = useState(false);
  const [vesselQuantity, setVesselQuantity] = useState('0');
  const [vesselType, setVesselType] = useState('');
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemQty, setItemQty] = useState('1');
  const [itemPrice, setItemPrice] = useState('100');

  const { data: orders = [], refetch } = useQuery({
    queryKey: ['orders', priorityFilter],
    queryFn: () => api.get<Order[]>(`/orders?priority=${priorityFilter}`),
  });

  const { data: alerts } = useQuery({
    queryKey: ['order-alerts'],
    queryFn: () =>
      api.get<{
        emergencyOrders: Order[];
        nextDayPrep: Order[];
        overdueOrders: Order[];
        pendingVessels: Order[];
      }>('/orders/alerts/summary'),
  });

  const createOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/orders', {
      customerName,
      customerMobile,
      deliveryAddress: deliveryAddress || null,
      deliveryDate,
      deliveryTime,
      priority,
      transportType,
      vehicleDetails: vehicleDetails || null,
      driverName: driverName || null,
      driverMobile: driverMobile || null,
      transportCharge: Number(transportCharge) || 0,
      advancePaid: Number(advancePaid) || 0,
      vesselProvided,
      vesselQuantity: Number(vesselQuantity) || 0,
      vesselType: vesselType || null,
      specialInstructions: specialInstructions || null,
      customerConfirmed: true,
      items: [
        {
          itemName: itemName || 'Catering Meal Box',
          quantity: Number(itemQty) || 1,
          unitPrice: Number(itemPrice) || 0,
        },
      ],
    });
    setShowModal(false);
    refetch();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Advance, Scheduled & Emergency Orders</h1>
          <p className="text-sm text-slate-500">Reminders, transport & vessel return tracking</p>
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="px-4 py-2.5 rounded-xl bg-amber-600 text-white font-bold text-sm flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Book Order
        </button>
      </div>

      {/* Alert Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900">
          <div className="flex items-center gap-2 font-bold text-rose-700 dark:text-rose-300">
            <AlertTriangle className="w-5 h-5" /> Emergency Orders ({alerts?.emergencyOrders.length ?? 0})
          </div>
          <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">
            Urgent orders requiring immediate kitchen attention
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900">
          <div className="flex items-center gap-2 font-bold text-amber-700 dark:text-amber-300">
            <Calendar className="w-5 h-5" /> Today / Next-Day Prep ({alerts?.nextDayPrep.length ?? 0})
          </div>
          <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">
            Scheduled orders for today and tomorrow
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900">
          <div className="flex items-center gap-2 font-bold text-blue-700 dark:text-blue-300">
            <PackageCheck className="w-5 h-5" /> Pending Vessels ({alerts?.pendingVessels.length ?? 0})
          </div>
          <p className="text-xs text-blue-600 dark:text-blue-400 mt-1">
            Restaurant vessels awaiting customer return
          </p>
        </div>
      </div>

      <div className="flex gap-2">
        {(['', 'EMERGENCY', 'PRE_PLANNED', 'NORMAL'] as const).map((p) => (
          <button
            key={p || 'ALL'}
            type="button"
            onClick={() => setPriorityFilter(p)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold ${
              priorityFilter === p
                ? 'bg-amber-600 text-white'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
            }`}
          >
            {p || 'All Priorities'}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {orders.map((o) => (
          <div
            key={o.id}
            className={`p-4 rounded-2xl bg-white dark:bg-slate-900 border space-y-2.5 ${
              o.priority === 'EMERGENCY'
                ? 'border-rose-500 ring-1 ring-rose-500/40'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-bold text-base">{o.orderNumber}</span>
                <span
                  className={`px-2 py-0.5 rounded text-xs font-bold ${
                    o.priority === 'EMERGENCY'
                      ? 'bg-rose-600 text-white'
                      : o.priority === 'PRE_PLANNED'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {o.priority}
                </span>
              </div>
              <select
                value={o.status}
                onChange={async (e) => {
                  await api.patch(`/orders/${o.id}/status`, { status: e.target.value });
                  refetch();
                }}
                className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-xs font-bold"
              >
                <option value="CONFIRMED">CONFIRMED</option>
                <option value="PREPARING">PREPARING</option>
                <option value="READY">READY</option>
                <option value="DISPATCHED">DISPATCHED</option>
                <option value="COMPLETED">COMPLETED</option>
                <option value="CANCELLED">CANCELLED</option>
              </select>
            </div>

            <div className="text-sm">
              <div className="font-semibold">
                {o.customerName} ({o.customerMobile})
              </div>
              <div className="text-xs text-slate-500">
                Delivery: {new Date(o.deliveryDate).toLocaleDateString()} at {o.deliveryTime}
                {o.deliveryAddress ? ` • ${o.deliveryAddress}` : ''}
              </div>
            </div>

            {o.transportType === 'RESTAURANT_ARRANGED' && (
              <div className="text-xs p-2 rounded-xl bg-slate-50 dark:bg-slate-800 flex items-center gap-2">
                <Truck className="w-4 h-4 text-amber-600" />
                <span>
                  {o.vehicleDetails} • Driver: {o.driverName} ({o.driverMobile})
                </span>
              </div>
            )}

            <div className="flex justify-between items-center text-sm pt-2 border-t border-slate-100 dark:border-slate-800">
              <span>
                Total: <strong>₹{o.totalAmount.toFixed(2)}</strong> • Adv: ₹{o.advancePaid.toFixed(2)}
              </span>
              <span className="font-bold text-rose-600">Bal: ₹{o.balanceAmount.toFixed(2)}</span>
            </div>
          </div>
        ))}
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={createOrder} className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-lg space-y-3 my-8">
            <h3 className="font-bold text-lg">Book Advance / Scheduled Order</h3>
            <div className="grid grid-cols-2 gap-2">
              <input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Customer Name" className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
              <input required value={customerMobile} onChange={(e) => setCustomerMobile(e.target.value)} placeholder="Mobile Number" className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
            </div>
            <input value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} placeholder="Delivery Address" className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
            <div className="grid grid-cols-3 gap-2">
              <input type="date" required value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
              <input type="time" required value={deliveryTime} onChange={(e) => setDeliveryTime(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
              <select value={priority} onChange={(e) => setPriority(e.target.value as any)} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
                <option value="NORMAL">Normal</option>
                <option value="PRE_PLANNED">Pre-Planned</option>
                <option value="EMERGENCY">Emergency</option>
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input required value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="Order Item Name" className="col-span-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
              <input required type="number" value={itemQty} onChange={(e) => setItemQty(e.target.value)} placeholder="Qty" className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
              <input required type="number" value={itemPrice} onChange={(e) => setItemPrice(e.target.value)} placeholder="Unit Price" className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
            </div>
            <select value={transportType} onChange={(e) => setTransportType(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm">
              <option value="CUSTOMER_PICKUP">Customer Pickup</option>
              <option value="CUSTOMER_OWN">Customer's Own Transport</option>
              <option value="RESTAURANT_ARRANGED">Restaurant-Arranged Transport</option>
              <option value="OTHER">Other</option>
            </select>
            {transportType === 'RESTAURANT_ARRANGED' && (
              <div className="grid grid-cols-2 gap-2">
                <input value={vehicleDetails} onChange={(e) => setVehicleDetails(e.target.value)} placeholder="Vehicle Details" className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
                <input value={driverName} onChange={(e) => setDriverName(e.target.value)} placeholder="Driver Name" className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
                <input value={driverMobile} onChange={(e) => setDriverMobile(e.target.value)} placeholder="Driver Mobile" className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
                <input type="number" value={transportCharge} onChange={(e) => setTransportCharge(e.target.value)} placeholder="Transport Charge" className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <input type="number" value={advancePaid} onChange={(e) => setAdvancePaid(e.target.value)} placeholder="Advance Paid" className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={vesselProvided} onChange={(e) => setVesselProvided(e.target.checked)} />
                Vessels Provided
              </label>
            </div>
            {vesselProvided && (
              <div className="grid grid-cols-2 gap-2">
                <input type="number" value={vesselQuantity} onChange={(e) => setVesselQuantity(e.target.value)} placeholder="Vessel Qty" className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
                <input value={vesselType} onChange={(e) => setVesselType(e.target.value)} placeholder="Vessel Type (e.g. Steel Drums)" className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
              </div>
            )}
            <input value={specialInstructions} onChange={(e) => setSpecialInstructions(e.target.value)} placeholder="Special Instructions" className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="flex-1 py-2.5 rounded-xl border border-slate-300">Cancel</button>
              <button type="submit" className="flex-1 py-2.5 rounded-xl bg-amber-600 text-white font-bold">Book Order</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
