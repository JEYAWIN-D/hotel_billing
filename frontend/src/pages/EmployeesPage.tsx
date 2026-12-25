import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, CalendarCheck, Wallet } from 'lucide-react';
import { api } from '../lib/api';
import { calculateEmployeeWage } from '@pos/shared';

interface Employee {
  id: string;
  employeeCode: string;
  name: string;
  mobile: string;
  designation: string;
  wageType: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'HOURLY';
  wageAmount: number;
  isActive: boolean;
  pendingAdvance: number;
  lastWageBalance: number;
}

export function EmployeesPage() {
  const [showAdd, setShowAdd] = useState(false);
  const [showWageModal, setShowWageModal] = useState<Employee | null>(null);
  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));

  // Employee form
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [designation, setDesignation] = useState('');
  const [wageType, setWageType] = useState<'DAILY' | 'WEEKLY' | 'MONTHLY' | 'HOURLY'>('DAILY');
  const [wageAmount, setWageAmount] = useState('');

  // Wage pay form
  const [presentDays, setPresentDays] = useState('1');
  const [halfDays, setHalfDays] = useState('0');
  const [overtimeHours, setOvertimeHours] = useState('0');
  const [advanceRecovered, setAdvanceRecovered] = useState('0');
  const [amountPaid, setAmountPaid] = useState('');
  const [payMethod, setPayMethod] = useState('CASH');
  const [wageError, setWageError] = useState('');
  const [wageSuccess, setWageSuccess] = useState('');

  const { data: employees = [], refetch } = useQuery({
    queryKey: ['employees'],
    queryFn: () => api.get<Employee[]>('/employees'),
  });

  const { data: wageHistory = [], refetch: refetchWages } = useQuery({
    queryKey: ['wage-history'],
    queryFn: () => api.get<any[]>('/employees/wages/history'),
  });

  const markAttendance = async (employeeId: string, status: 'PRESENT' | 'ABSENT' | 'HALF_DAY') => {
    await api.post('/employees/attendance', {
      date: attDate,
      records: [{ employeeId, status }],
    });
    alert(`Marked ${status} for ${attDate}`);
  };

  const addEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/employees', {
      name,
      mobile,
      designation,
      joiningDate: new Date().toISOString().slice(0, 10),
      wageType,
      wageAmount: Number(wageAmount),
    });
    setName('');
    setMobile('');
    setDesignation('');
    setWageAmount('');
    setShowAdd(false);
    refetch();
  };

  const wagePreview = useMemo(() => {
    if (!showWageModal) return null;
    return calculateEmployeeWage({
      wageType: showWageModal.wageType,
      baseRate: showWageModal.wageAmount,
      presentDays: Number(presentDays) || 0,
      halfDays: Number(halfDays) || 0,
      overtimeHours: Number(overtimeHours) || 0,
      overtimeRatePerHour: 50,
      advanceRecovered: Number(advanceRecovered) || 0,
    });
  }, [showWageModal, presentDays, halfDays, overtimeHours, advanceRecovered]);

  const payWage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showWageModal) return;
    setWageError('');
    try {
      await api.post('/employees/wages/pay', {
        employeeId: showWageModal.id,
        periodStart: new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10),
        periodEnd: new Date().toISOString().slice(0, 10),
        presentDays: Number(presentDays) || 0,
        halfDays: Number(halfDays) || 0,
        overtimeHours: Number(overtimeHours) || 0,
        overtimeRatePerHour: 50,
        advanceRecovered: Number(advanceRecovered) || 0,
        amountPaid: Number(amountPaid) || 0,
        paymentMethod: payMethod,
      });
      setWageSuccess(`Paid ₹${Number(amountPaid).toFixed(2)} to ${showWageModal.name}.`);
      setShowWageModal(null);
      refetch();
      refetchWages();
    } catch (err: any) {
      setWageError(err?.message || 'Failed to record wage payment');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Employee & Wage Management</h1>
          <p className="text-sm text-slate-500">Attendance, automatic wage calculation & advance recovery</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={attDate}
            onChange={(e) => setAttDate(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
          />
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="px-4 py-2.5 rounded-xl bg-amber-600 text-white font-bold text-sm flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add Employee
          </button>
        </div>
      </div>

      {wageSuccess && (
        <div className="p-3 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-sm font-semibold flex justify-between">
          <span>{wageSuccess}</span>
          <button type="button" onClick={() => setWageSuccess('')} className="text-xs underline">Dismiss</button>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500">
            <tr>
              <th className="p-3.5">Employee</th>
              <th className="p-3.5">Role</th>
              <th className="p-3.5">Wage</th>
              <th className="p-3.5 text-right">Pending Advance</th>
              <th className="p-3.5 text-center">Quick Attendance ({attDate})</th>
              <th className="p-3.5 text-right">Pay Wage</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {employees.map((emp) => (
              <tr key={emp.id}>
                <td className="p-3.5">
                  <div className="font-semibold">{emp.name}</div>
                  <div className="text-xs text-slate-500">{emp.employeeCode} • {emp.mobile}</div>
                </td>
                <td className="p-3.5">{emp.designation}</td>
                <td className="p-3.5 font-semibold">
                  ₹{emp.wageAmount.toFixed(2)} / {emp.wageType}
                </td>
                <td className="p-3.5 text-right font-bold text-amber-600">
                  {emp.pendingAdvance > 0 ? `₹${emp.pendingAdvance.toFixed(2)}` : '-'}
                </td>
                <td className="p-3.5 text-center space-x-1">
                  <button
                    type="button"
                    onClick={() => markAttendance(emp.id, 'PRESENT')}
                    className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-bold"
                  >
                    P
                  </button>
                  <button
                    type="button"
                    onClick={() => markAttendance(emp.id, 'HALF_DAY')}
                    className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 text-xs font-bold"
                  >
                    H
                  </button>
                  <button
                    type="button"
                    onClick={() => markAttendance(emp.id, 'ABSENT')}
                    className="px-2.5 py-1 rounded-lg bg-rose-100 text-rose-800 text-xs font-bold"
                  >
                    A
                  </button>
                </td>
                <td className="p-3.5 text-right">
                  <button
                    type="button"
                    onClick={() => {
                      const defDays = emp.wageType === 'DAILY' ? '1' : emp.wageType === 'WEEKLY' ? '7' : '26';
                      setPresentDays(defDays);
                      setHalfDays('0');
                      setOvertimeHours('0');
                      setWageError('');
                      setShowWageModal(emp);
                      setAdvanceRecovered(String(emp.pendingAdvance));
                      const preview = calculateEmployeeWage({
                        wageType: emp.wageType,
                        baseRate: emp.wageAmount,
                        presentDays: Number(defDays),
                        halfDays: 0,
                        advanceRecovered: emp.pendingAdvance,
                      });
                      setAmountPaid(String(preview.netPayable));
                    }}
                    className="px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Wallet className="w-3.5 h-3.5" /> Pay
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Recent Wage Payments */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4">
        <h3 className="font-bold mb-3 flex items-center gap-2">
          <CalendarCheck className="w-4 h-4 text-amber-600" /> Recent Wage Payments
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-slate-500 uppercase">
              <tr>
                <th className="py-2">Date</th>
                <th className="py-2">Employee</th>
                <th className="py-2 text-right">Gross</th>
                <th className="py-2 text-right">Adv. Recovered</th>
                <th className="py-2 text-right">Paid</th>
                <th className="py-2 text-right">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {wageHistory.slice(0, 10).map((w) => (
                <tr key={w.id}>
                  <td className="py-2">{new Date(w.paymentDate).toLocaleDateString()}</td>
                  <td className="py-2 font-semibold">{w.employee?.name}</td>
                  <td className="py-2 text-right">₹{w.grossWage.toFixed(2)}</td>
                  <td className="py-2 text-right text-amber-600">₹{w.advanceRecovered.toFixed(2)}</td>
                  <td className="py-2 text-right font-bold text-emerald-600">₹{w.amountPaid.toFixed(2)}</td>
                  <td className="py-2 text-right text-rose-600">₹{w.remainingBalance.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={addEmployee} className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-md space-y-3">
            <h3 className="font-bold text-lg">Add Employee</h3>
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Full Name" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            <input required value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="Mobile Number" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            <input required value={designation} onChange={(e) => setDesignation(e.target.value)} placeholder="Designation (e.g. Cook, Waiter)" className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            <div className="grid grid-cols-2 gap-2">
              <select value={wageType} onChange={(e) => setWageType(e.target.value as any)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
                <option value="DAILY">Daily Wage</option>
                <option value="WEEKLY">Weekly Wage</option>
                <option value="MONTHLY">Monthly Salary</option>
                <option value="HOURLY">Hourly Wage</option>
              </select>
              <input required type="number" value={wageAmount} onChange={(e) => setWageAmount(e.target.value)} placeholder="Wage Rate" className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            </div>
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setShowAdd(false)} className="flex-1 py-2.5 rounded-xl border border-slate-300">Cancel</button>
              <button type="submit" className="flex-1 py-2.5 rounded-xl bg-amber-600 text-white font-bold">Save</button>
            </div>
          </form>
        </div>
      )}

      {showWageModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={payWage} className="bg-white dark:bg-slate-900 rounded-2xl p-5 w-full max-w-md space-y-3">
            <h3 className="font-bold text-lg">Pay Wage — {showWageModal.name}</h3>
            {wageError && (
              <div className="p-2.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold">
                {wageError}
              </div>
            )}
            {wagePreview && (
              <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs space-y-1">
                <div className="flex justify-between"><span>Gross Wage ({showWageModal.wageType} @ ₹{showWageModal.wageAmount}):</span><span className="font-bold">₹{wagePreview.grossWage.toFixed(2)}</span></div>
                <div className="flex justify-between"><span>Overtime Pay:</span><span>+₹{wagePreview.overtimePay.toFixed(2)}</span></div>
                <div className="flex justify-between text-amber-600"><span>Advance Recovery:</span><span>-₹{wagePreview.totalDeductions.toFixed(2)}</span></div>
                <div className="flex justify-between font-extrabold text-sm pt-1 border-t border-slate-300 dark:border-slate-700"><span>Net Payable:</span><span className="text-emerald-600">₹{wagePreview.netPayable.toFixed(2)}</span></div>
              </div>
            )}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-xs">Present Days</label>
                <input type="number" step="0.5" value={presentDays} onChange={(e) => setPresentDays(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
              </div>
              <div>
                <label className="text-xs">Half Days</label>
                <input type="number" value={halfDays} onChange={(e) => setHalfDays(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
              </div>
              <div>
                <label className="text-xs">OT Hours</label>
                <input type="number" value={overtimeHours} onChange={(e) => setOvertimeHours(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs">Advance Recovery</label>
                <input type="number" value={advanceRecovered} onChange={(e) => setAdvanceRecovered(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
              </div>
              <div>
                <label className="text-xs">Amount Paid Now</label>
                <input type="number" required value={amountPaid} onChange={(e) => setAmountPaid(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent font-bold" />
              </div>
            </div>
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800">
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
            </select>
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setShowWageModal(null)} className="flex-1 py-2.5 rounded-xl border border-slate-300">Cancel</button>
              <button type="submit" className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white font-bold">Record Wage Payment</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
