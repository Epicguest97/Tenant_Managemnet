import React, { useState, useEffect } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { apiClient } from '@/api/client';
import { Link } from 'react-router-dom';
import StatCard from '@/components/StatCard';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DollarSign, Clock, Building2, FileText, CreditCard, ArrowRight, CheckCircle2, TrendingUp } from 'lucide-react';
import LeaseCalendar from '@/components/LeaseCalendar';

export default function Dashboard() {
  const { user } = useAuth();
  const isOwner = user?.role === 'admin';
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({});

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    try {
      if (isOwner) {
        const [properties, leases, payments] = await Promise.all([
          apiClient.entities.Property.list(),
          apiClient.entities.Lease.filter({ status: 'active' }),
          apiClient.entities.Payment.list('-created_date', 50),
        ]);
        const approved = payments.filter(p => p.status === 'approved');
        const pending = payments.filter(p => p.status === 'pending');
        const totalRevenue = approved.reduce((s, p) => s + (p.amount || 0), 0);
        const expectedMonthly = leases.reduce((s, l) => s + (l.rent_amount || 0), 0);
        setData({ properties, leases, pending, totalRevenue, expectedMonthly, activeLeases: leases });
      } else {
        const [leases, payments] = await Promise.all([
          apiClient.entities.Lease.filter({ tenant_id: user.id, status: 'active' }),
          apiClient.entities.Payment.filter({ tenant_id: user.id }, '-created_date', 50),
        ]);
        const currentLease = leases[0];
        const pending = payments.filter(p => p.status === 'pending');
        const approved = payments.filter(p => p.status === 'approved');
        setData({ currentLease, payments, pending, approved });
      }
    } catch (e) {
      console.error('Dashboard error:', e);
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

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl lg:text-3xl font-heading font-bold text-foreground">
          {isOwner ? 'Owner Dashboard' : 'My Dashboard'}
        </h1>
        <p className="text-muted-foreground mt-1">Welcome back, {user?.full_name || user?.email}</p>
      </div>
      {isOwner ? <OwnerView data={data} /> : <TenantView data={data} />}
    </div>
  );
}

function OwnerView({ data }) {
  const { properties = [], activeLeases = [], pending = [], totalRevenue = 0, expectedMonthly = 0 } = data;
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Revenue" value={`$${totalRevenue.toLocaleString()}`} icon={DollarSign} accent="green" />
        <StatCard label="Pending Approvals" value={pending.length} icon={Clock} accent="amber" subtitle="Awaiting review" />
        <StatCard label="Active Properties" value={properties.length} icon={Building2} accent="primary" />
        <StatCard label="Expected Monthly" value={`$${expectedMonthly.toLocaleString()}`} icon={TrendingUp} accent="blue" />
      </div>

      <LeaseCalendar leases={activeLeases} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-heading font-semibold text-lg">Pending Approvals</h2>
            <Link to="/payments"><Button variant="ghost" size="sm" className="text-primary">View all <ArrowRight className="w-3.5 h-3.5 ml-1" /></Button></Link>
          </div>
          {pending.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No pending payments to review</p>
          ) : (
            <div className="space-y-2">
              {pending.slice(0, 5).map(p => (
                <div key={p.id} className="flex items-center justify-between p-3 rounded-lg bg-secondary/50">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{p.tenant_name}</p>
                    <p className="text-xs text-muted-foreground truncate">{p.property_name} · {p.month}</p>
                  </div>
                  <span className="text-sm font-semibold ml-2">${(p.amount || 0).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-heading font-semibold text-lg">Properties</h2>
            <Link to="/properties"><Button variant="ghost" size="sm" className="text-primary">View all <ArrowRight className="w-3.5 h-3.5 ml-1" /></Button></Link>
          </div>
          {properties.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">No properties yet</p>
          ) : (
            <div className="space-y-2">
              {properties.slice(0, 5).map(prop => (
                <div key={prop.id} className="flex items-center justify-between p-3 rounded-lg bg-secondary/50">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{prop.name}</p>
                    <p className="text-xs text-muted-foreground truncate">{prop.address}</p>
                  </div>
                  <Badge variant={prop.status === 'leased' ? 'default' : 'secondary'} className="ml-2 capitalize">{prop.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function TenantView({ data }) {
  const { currentLease, payments = [], pending = [], approved = [] } = data;
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Rent Due" value={currentLease ? `$${(currentLease.rent_amount || 0).toLocaleString()}` : '—'} icon={DollarSign} accent="primary" subtitle={currentLease ? 'Per month' : 'No active lease'} />
        <StatCard label="Pending Payments" value={pending.length} icon={Clock} accent="amber" />
        <StatCard label="Approved Payments" value={approved.length} icon={CheckCircle2} accent="green" />
      </div>

      {currentLease && (
        <Card className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-heading font-semibold text-lg">Current Lease</h2>
            <Link to="/payments"><Button size="sm">Submit Payment <ArrowRight className="w-3.5 h-3.5 ml-1" /></Button></Link>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div><p className="text-xs text-muted-foreground">Property</p><p className="text-sm font-medium mt-1">{currentLease.property_name}</p></div>
            <div><p className="text-xs text-muted-foreground">Monthly Rent</p><p className="text-sm font-medium mt-1">${(currentLease.rent_amount || 0).toLocaleString()}</p></div>
            <div><p className="text-xs text-muted-foreground">Start Date</p><p className="text-sm font-medium mt-1">{currentLease.start_date}</p></div>
            <div><p className="text-xs text-muted-foreground">End Date</p><p className="text-sm font-medium mt-1">{currentLease.end_date}</p></div>
          </div>
        </Card>
      )}

      <LeaseCalendar leases={currentLease ? [currentLease] : []} />

      <Card className="p-6">
        <h2 className="font-heading font-semibold text-lg mb-4">Recent Payments</h2>
        {payments.length === 0 ? (
          <p className="text-sm text-muted-foreground py-8 text-center">No payment history yet</p>
        ) : (
          <div className="space-y-2">
            {payments.slice(0, 5).map(p => (
              <div key={p.id} className="flex items-center justify-between p-3 rounded-lg bg-secondary/50">
                <div>
                  <p className="text-sm font-medium">{p.month}</p>
                  <p className="text-xs text-muted-foreground">{p.property_name}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold">${(p.amount || 0).toLocaleString()}</span>
                  <Badge variant={p.status === 'approved' ? 'default' : p.status === 'pending' ? 'secondary' : 'destructive'} className="capitalize">{p.status}</Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}