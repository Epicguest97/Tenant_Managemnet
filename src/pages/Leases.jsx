import React, { useState, useEffect } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { apiClient } from '@/api/client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Plus, FileText, Calendar, DollarSign, User, XCircle } from 'lucide-react';

export default function Leases() {
  const { user } = useAuth();
  const isOwner = user?.role === 'admin';
  const [leases, setLeases] = useState([]);
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    property_id: '', tenant_name: '', tenant_email: '',
    rent_amount: '', start_date: '', end_date: '', deposit_amount: '', notes: ''
  });

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    try {
      let leaseData;
      if (isOwner) {
        leaseData = await apiClient.entities.Lease.list('-created_date');
        const propData = await apiClient.entities.Property.list();
        setProperties(propData);
      } else {
        leaseData = await apiClient.entities.Lease.filter({ tenant_id: user.id }, '-created_date');
      }
      setLeases(leaseData);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const openCreate = () => {
    setForm({
      property_id: '', tenant_name: '', tenant_email: '',
      rent_amount: '', start_date: '', end_date: '', deposit_amount: '', notes: ''
    });
    setDialogOpen(true);
  };

  const handlePropertyChange = (propId) => {
    const prop = properties.find(p => p.id === propId);
    setForm(f => ({
      ...f,
      property_id: propId,
      rent_amount: prop?.monthly_rent || f.rent_amount
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const prop = properties.find(p => p.id === form.property_id);
      await apiClient.entities.Lease.create({
        property_id: form.property_id,
        property_name: prop?.name || '',
        tenant_name: form.tenant_name,
        tenant_email: form.tenant_email,
        tenant_id: user.id,
        rent_amount: Number(form.rent_amount) || 0,
        start_date: form.start_date,
        end_date: form.end_date,
        deposit_amount: form.deposit_amount ? Number(form.deposit_amount) : null,
        status: 'active',
        notes: form.notes,
      });
      await apiClient.entities.Property.update(form.property_id, { status: 'leased' });
      setDialogOpen(false);
      loadData();
    } catch (e) {
      console.error('Lease create error:', e);
    } finally {
      setSubmitting(false);
    }
  };

  const handleTerminate = async (id, propertyId) => {
    if (!confirm('Terminate this lease?')) return;
    await apiClient.entities.Lease.update(id, { status: 'terminated' });
    if (propertyId) {
      await apiClient.entities.Property.update(propertyId, { status: 'available' });
    }
    loadData();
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
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl lg:text-3xl font-heading font-bold">Leases</h1>
          <p className="text-muted-foreground mt-1">
            {isOwner ? 'Manage tenant leases and assignments' : 'Your lease information'}
          </p>
        </div>
        {isOwner && <Button onClick={openCreate}><Plus className="w-4 h-4 mr-1" /> New Lease</Button>}
      </div>

      {leases.length === 0 ? (
        <Card className="p-12 text-center">
          <FileText className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
          <p className="text-muted-foreground">No leases found.{isOwner && ' Create a new lease to get started.'}</p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {leases.map(lease => (
            <Card key={lease.id} className="p-6">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h3 className="font-semibold text-foreground">{lease.property_name}</h3>
                  <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                    <User className="w-3 h-3" /> {lease.tenant_name || lease.tenant_email || 'Unassigned'}
                  </p>
                </div>
                <Badge
                  variant={lease.status === 'active' ? 'default' : lease.status === 'terminated' ? 'destructive' : 'secondary'}
                  className="capitalize"
                >
                  {lease.status}
                </Badge>
              </div>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground flex items-center gap-1"><DollarSign className="w-3 h-3" /> Monthly Rent</p>
                  <p className="font-medium mt-0.5">${(lease.rent_amount || 0).toLocaleString()}</p>
                </div>
                {lease.deposit_amount ? (
                  <div>
                    <p className="text-xs text-muted-foreground">Security Deposit</p>
                    <p className="font-medium mt-0.5">${(lease.deposit_amount || 0).toLocaleString()}</p>
                  </div>
                ) : null}
                <div>
                  <p className="text-xs text-muted-foreground flex items-center gap-1"><Calendar className="w-3 h-3" /> Start Date</p>
                  <p className="font-medium mt-0.5">{lease.start_date}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground flex items-center gap-1"><Calendar className="w-3 h-3" /> End Date</p>
                  <p className="font-medium mt-0.5">{lease.end_date}</p>
                </div>
              </div>
              {lease.notes && <p className="text-sm text-muted-foreground mt-4 pt-4 border-t border-border">{lease.notes}</p>}
              {isOwner && lease.status === 'active' && (
                <Button variant="outline" size="sm" onClick={() => handleTerminate(lease.id, lease.property_id)} className="mt-4 text-destructive hover:text-destructive">
                  <XCircle className="w-3.5 h-3.5 mr-1" /> Terminate Lease
                </Button>
              )}
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create New Lease</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label>Property</Label>
              <Select value={form.property_id} onValueChange={handlePropertyChange} required>
                <SelectTrigger><SelectValue placeholder="Select a property" /></SelectTrigger>
                <SelectContent>
                  {properties.filter(p => p.status !== 'leased').map(p => (
                    <SelectItem key={p.id} value={p.id}>{p.name} — ${p.monthly_rent}/mo</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Tenant Name</Label>
                <Input value={form.tenant_name} onChange={e => setForm(f => ({ ...f, tenant_name: e.target.value }))} placeholder="John Doe" required />
              </div>
              <div>
                <Label>Tenant Email</Label>
                <Input type="email" value={form.tenant_email} onChange={e => setForm(f => ({ ...f, tenant_email: e.target.value }))} placeholder="tenant@email.com" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Monthly Rent ($)</Label>
                <Input type="number" value={form.rent_amount} onChange={e => setForm(f => ({ ...f, rent_amount: e.target.value }))} required />
              </div>
              <div>
                <Label>Security Deposit ($)</Label>
                <Input type="number" value={form.deposit_amount} onChange={e => setForm(f => ({ ...f, deposit_amount: e.target.value }))} placeholder="2500" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Start Date</Label>
                <Input type="date" value={form.start_date} onChange={e => setForm(f => ({ ...f, start_date: e.target.value }))} required />
              </div>
              <div>
                <Label>End Date</Label>
                <Input type="date" value={form.end_date} onChange={e => setForm(f => ({ ...f, end_date: e.target.value }))} required />
              </div>
            </div>
            <div>
              <Label>Notes</Label>
              <Textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} placeholder="Optional lease notes..." />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={submitting}>{submitting ? 'Creating...' : 'Create Lease'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}