import React, { useState, useEffect } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { apiClient } from '@/api/client';
import StatCard from '@/components/StatCard';
import { Card } from '@/components/ui/card';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, CartesianGrid, Legend } from 'recharts';
import { DollarSign, TrendingUp, TrendingDown, Wallet, FileText } from 'lucide-react';

const PIE_COLORS = ['#10b981', '#f59e0b', '#ef4444'];

export default function Analytics() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({});

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    try {
      const [payments, leases, properties] = await Promise.all([
        apiClient.entities.Payment.list('-created_date', 200),
        apiClient.entities.Lease.filter({ status: 'active' }),
        apiClient.entities.Property.list(),
      ]);

      const approved = payments.filter(p => p.status === 'approved');
      const pending = payments.filter(p => p.status === 'pending');
      const rejected = payments.filter(p => p.status === 'rejected');

      const totalCollected = approved.reduce((s, p) => s + (p.amount || 0), 0);
      const totalPending = pending.reduce((s, p) => s + (p.amount || 0), 0);
      const expectedMonthly = leases.reduce((s, l) => s + (l.rent_amount || 0), 0);
      const outstanding = Math.max(0, expectedMonthly - totalCollected);

      // Group by month
      const monthlyMap = {};
      approved.forEach(p => {
        const month = p.month || 'Unknown';
        if (!monthlyMap[month]) monthlyMap[month] = { month, collected: 0, pending: 0 };
        monthlyMap[month].collected += p.amount || 0;
      });
      pending.forEach(p => {
        const month = p.month || 'Unknown';
        if (!monthlyMap[month]) monthlyMap[month] = { month, collected: 0, pending: 0 };
        monthlyMap[month].pending += p.amount || 0;
      });
      const monthlyData = Object.values(monthlyMap).sort((a, b) => a.month.localeCompare(b.month)).slice(-6);

      // Property revenue
      const propMap = {};
      approved.forEach(p => {
        const name = p.property_name || 'Unknown';
        propMap[name] = (propMap[name] || 0) + (p.amount || 0);
      });
      const propertyRevenue = Object.entries(propMap)
        .map(([name, revenue]) => ({ name, revenue }))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5);

      const pieData = [
        { name: 'Approved', value: approved.length },
        { name: 'Pending', value: pending.length },
        { name: 'Rejected', value: rejected.length },
      ].filter(d => d.value > 0);

      setData({
        totalCollected, totalPending, outstanding, expectedMonthly,
        monthlyData, propertyRevenue, pieData,
        paymentCount: payments.length,
      });
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="w-8 h-8 border-4 border-secondary border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  const { totalCollected = 0, totalPending = 0, outstanding = 0, expectedMonthly = 0, monthlyData = [], propertyRevenue = [], pieData = [] } = data;

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl lg:text-3xl font-heading font-bold">Financial Analytics</h1>
        <p className="text-muted-foreground mt-1">Revenue insights and payment tracking</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard label="Total Collected" value={`$${totalCollected.toLocaleString()}`} icon={DollarSign} accent="green" />
        <StatCard label="Pending Payments" value={`$${totalPending.toLocaleString()}`} icon={TrendingUp} accent="amber" />
        <StatCard label="Outstanding Balance" value={`$${outstanding.toLocaleString()}`} icon={TrendingDown} accent="red" />
        <StatCard label="Expected Monthly" value={`$${expectedMonthly.toLocaleString()}`} icon={Wallet} accent="blue" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        <Card className="p-6 lg:col-span-2">
          <h2 className="font-heading font-semibold text-lg mb-6">Monthly Revenue</h2>
          {monthlyData.length === 0 ? (
            <p className="text-sm text-muted-foreground py-12 text-center">No payment data available yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={monthlyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                <YAxis tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" />
                <Tooltip
                  contentStyle={{ background: 'white', border: '1px solid hsl(var(--border))', borderRadius: '8px', fontSize: '13px' }}
                  formatter={(v) => `$${v.toLocaleString()}`}
                />
                <Legend wrapperStyle={{ fontSize: '13px' }} />
                <Bar dataKey="collected" name="Collected" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="pending" name="Pending" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>

        <Card className="p-6">
          <h2 className="font-heading font-semibold text-lg mb-6">Payment Status</h2>
          {pieData.length === 0 ? (
            <p className="text-sm text-muted-foreground py-12 text-center">No payments yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label={({ name, value }) => `${name}: ${value}`}>
                  {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i]} />)}
                </Pie>
                <Tooltip contentStyle={{ background: 'white', border: '1px solid hsl(var(--border))', borderRadius: '8px', fontSize: '13px' }} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </Card>
      </div>

      <Card className="p-6">
        <h2 className="font-heading font-semibold text-lg mb-6">Top Properties by Revenue</h2>
        {propertyRevenue.length === 0 ? (
          <p className="text-sm text-muted-foreground py-12 text-center">No revenue data available yet.</p>
        ) : (
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={propertyRevenue} layout="vertical" margin={{ left: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" tickFormatter={(v) => `$${v.toLocaleString()}`} />
              <YAxis type="category" dataKey="name" tick={{ fontSize: 12 }} stroke="hsl(var(--muted-foreground))" width={120} />
              <Tooltip
                contentStyle={{ background: 'white', border: '1px solid hsl(var(--border))', borderRadius: '8px', fontSize: '13px' }}
                formatter={(v) => `$${v.toLocaleString()}`}
              />
              <Bar dataKey="revenue" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </Card>
    </div>
  );
}