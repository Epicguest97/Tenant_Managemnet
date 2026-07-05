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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Upload, CheckCircle2, XCircle, Clock, CreditCard, FileImage, Receipt } from 'lucide-react';

const paymentMethods = [
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'check', label: 'Check' },
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Credit/Debit Card' },
  { value: 'mobile_payment', label: 'Mobile Payment' },
  { value: 'other', label: 'Other' },
];

export default function Payments() {
  const { user } = useAuth();
  const isOwner = user?.role === 'admin';
  const [loading, setLoading] = useState(true);
  const [payments, setPayments] = useState([]);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [reviewing, setReviewing] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [leases, setLeases] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({ lease_id: '', month: '', amount: '', payment_method: 'bank_transfer', receipt_url: '', notes: '' });
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    try {
      let data;
      if (isOwner) {
        data = await apiClient.entities.Payment.list('-created_date');
      } else {
        data = await apiClient.entities.Payment.filter({ tenant_id: user.id }, '-created_date');
        const leaseData = await apiClient.entities.Lease.filter({ tenant_id: user.id, status: 'active' });
        setLeases(leaseData);
      }
      setPayments(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const openSubmit = () => {
    const now = new Date();
    const currentLease = leases[0];
    setForm({
      lease_id: currentLease?.id || '',
      month: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
      amount: currentLease?.rent_amount || '',
      payment_method: 'bank_transfer',
      receipt_url: '',
      notes: ''
    });
    setSubmitOpen(true);
  };

  const handleReceiptUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await apiClient.integrations.Core.UploadFile({ file });
      setForm(f => ({ ...f, receipt_url: file_url }));
    } catch (err) {
      console.error('Upload error:', err);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const lease = leases.find(l => l.id === form.lease_id);
      const today = new Date().toISOString().split('T')[0];
      await apiClient.entities.Payment.create({
        lease_id: form.lease_id,
        property_id: lease?.property_id || '',
        property_name: lease?.property_name || '',
        tenant_id: user.id,
        tenant_name: user?.full_name || user?.email,
        month: form.month,
        amount: Number(form.amount) || 0,
        payment_method: form.payment_method,
        receipt_url: form.receipt_url,
        status: 'pending',
        submitted_date: today,
        notes: form.notes,
      });
      setSubmitOpen(false);
      loadData();
    } catch (err) {
      console.error('Payment submit error:', err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (payment) => {
    const today = new Date().toISOString().split('T')[0];
    await apiClient.entities.Payment.update(payment.id, { status: 'approved', reviewed_date: today, rejection_reason: '' });
    setReviewing(null);
    loadData();
  };

  const handleReject = async () => {
    if (!rejecting) return;
    const today = new Date().toISOString().split('T')[0];
    await apiClient.entities.Payment.update(rejecting.id, {
      status: 'rejected',
      reviewed_date: today,
      rejection_reason: rejectReason
    });
    setRejecting(null);
    setRejectReason('');
    loadData();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="w-8 h-8 border-4 border-secondary border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  const pending = payments.filter(p => p.status === 'pending');
  const approved = payments.filter(p => p.status === 'approved');
  const rejected = payments.filter(p => p.status === 'rejected');

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl lg:text-3xl font-heading font-bold">Payments</h1>
          <p className="text-muted-foreground mt-1">
            {isOwner ? 'Review and approve tenant payments' : 'Submit rent payments and track history'}
          </p>
        </div>
        {!isOwner && (
          <Button onClick={openSubmit} disabled={leases.length === 0}>
            <Upload className="w-4 h-4 mr-1" /> Submit Payment
          </Button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-4 mb-6">
        <Card className="p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center"><Clock className="w-5 h-5" /></div>
          <div><p className="text-xs text-muted-foreground">Pending</p><p className="text-xl font-bold">{pending.length}</p></div>
        </Card>
        <Card className="p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center"><CheckCircle2 className="w-5 h-5" /></div>
          <div><p className="text-xs text-muted-foreground">Approved</p><p className="text-xl font-bold">{approved.length}</p></div>
        </Card>
        <Card className="p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-red-50 text-red-600 flex items-center justify-center"><XCircle className="w-5 h-5" /></div>
          <div><p className="text-xs text-muted-foreground">Rejected</p><p className="text-xl font-bold">{rejected.length}</p></div>
        </Card>
      </div>

      {isOwner ? (
        <Tabs defaultValue="pending">
          <TabsList>
            <TabsTrigger value="pending">Pending ({pending.length})</TabsTrigger>
            <TabsTrigger value="approved">Approved ({approved.length})</TabsTrigger>
            <TabsTrigger value="rejected">Rejected ({rejected.length})</TabsTrigger>
          </TabsList>
          <TabsContent value="pending">
            <PaymentList payments={pending} onReview={setReviewing} onReject={setRejecting} />
          </TabsContent>
          <TabsContent value="approved">
            <PaymentList payments={approved} />
          </TabsContent>
          <TabsContent value="rejected">
            <PaymentList payments={rejected} showReason />
          </TabsContent>
        </Tabs>
      ) : (
        <Card className="p-6">
          <h2 className="font-heading font-semibold text-lg mb-4">Payment History</h2>
          {payments.length === 0 ? (
            <div className="text-center py-12">
              <Receipt className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
              <p className="text-muted-foreground">No payments submitted yet.</p>
              {leases.length > 0 && <Button onClick={openSubmit} className="mt-4"><Upload className="w-4 h-4 mr-1" /> Submit Your First Payment</Button>}
            </div>
          ) : (
            <PaymentList payments={payments} showReason />
          )}
        </Card>
      )}

      {/* Submit Payment Dialog (Tenant) */}
      <Dialog open={submitOpen} onOpenChange={setSubmitOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Submit Rent Payment</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label>Lease / Property</Label>
              <Select value={form.lease_id} onValueChange={v => setForm(f => ({ ...f, lease_id: v }))} required>
                <SelectTrigger><SelectValue placeholder="Select lease" /></SelectTrigger>
                <SelectContent>
                  {leases.map(l => (
                    <SelectItem key={l.id} value={l.id}>{l.property_name} — ${l.rent_amount}/mo</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Payment Month</Label>
                <Input type="month" value={form.month} onChange={e => setForm(f => ({ ...f, month: e.target.value }))} required />
              </div>
              <div>
                <Label>Amount ($)</Label>
                <Input type="number" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} required />
              </div>
            </div>
            <div>
              <Label>Payment Method</Label>
              <Select value={form.payment_method} onValueChange={v => setForm(f => ({ ...f, payment_method: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {paymentMethods.map(m => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Payment Receipt / Screenshot</Label>
              <Input type="file" accept="image/*" onChange={handleReceiptUpload} disabled={uploading} required />
              {uploading && <p className="text-xs text-muted-foreground mt-1">Uploading receipt...</p>}
              {form.receipt_url && (
                <div className="mt-2 relative">
                  <img src={form.receipt_url} alt="Receipt preview" className="w-full max-h-48 object-contain rounded-lg border border-border" />
                </div>
              )}
            </div>
            <div>
              <Label>Notes (Optional)</Label>
              <Textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} placeholder="Any additional info for the property owner..." />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSubmitOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={submitting || uploading || !form.receipt_url}>
                {submitting ? 'Submitting...' : 'Submit for Review'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Review Payment Dialog (Owner) */}
      <Dialog open={!!reviewing} onOpenChange={(o) => !o && setReviewing(null)}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Review Payment</DialogTitle></DialogHeader>
          {reviewing && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div><p className="text-xs text-muted-foreground">Tenant</p><p className="font-medium mt-0.5">{reviewing.tenant_name}</p></div>
                <div><p className="text-xs text-muted-foreground">Property</p><p className="font-medium mt-0.5">{reviewing.property_name}</p></div>
                <div><p className="text-xs text-muted-foreground">Month</p><p className="font-medium mt-0.5">{reviewing.month}</p></div>
                <div><p className="text-xs text-muted-foreground">Amount</p><p className="font-medium mt-0.5">${(reviewing.amount || 0).toLocaleString()}</p></div>
                <div><p className="text-xs text-muted-foreground">Method</p><p className="font-medium mt-0.5 capitalize">{(reviewing.payment_method || '').replace('_', ' ')}</p></div>
                <div><p className="text-xs text-muted-foreground">Submitted</p><p className="font-medium mt-0.5">{reviewing.submitted_date}</p></div>
              </div>
              {reviewing.receipt_url && (
                <div>
                  <Label>Receipt</Label>
                  <img src={reviewing.receipt_url} alt="Payment receipt" className="w-full rounded-lg border border-border mt-1" />
                </div>
              )}
              {reviewing.notes && (
                <div>
                  <Label>Tenant Notes</Label>
                  <p className="text-sm text-muted-foreground mt-1 p-3 bg-secondary/50 rounded-lg">{reviewing.notes}</p>
                </div>
              )}
              <div className="flex gap-3 pt-2">
                <Button onClick={() => handleApprove(reviewing)} className="flex-1 bg-emerald-600 hover:bg-emerald-700">
                  <CheckCircle2 className="w-4 h-4 mr-1" /> Approve
                </Button>
                <Button variant="outline" onClick={() => { setRejecting(reviewing); setReviewing(null); }} className="flex-1 text-destructive hover:text-destructive">
                  <XCircle className="w-4 h-4 mr-1" /> Reject
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Reject Reason Dialog (Owner) */}
      <Dialog open={!!rejecting} onOpenChange={(o) => { if (!o) { setRejecting(null); setRejectReason(''); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Reject Payment</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Please provide a reason for rejecting this payment. The tenant will be notified.</p>
            <div>
              <Label>Rejection Reason</Label>
              <Textarea value={rejectReason} onChange={e => setRejectReason(e.target.value)} rows={3} placeholder="e.g. Receipt is blurry, amount doesn't match, etc." />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => { setRejecting(null); setRejectReason(''); }}>Cancel</Button>
              <Button type="button" variant="destructive" onClick={handleReject} disabled={!rejectReason.trim()}>Reject Payment</Button>
            </DialogFooter>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PaymentList({ payments, onReview, onReject, showReason }) {
  if (payments.length === 0) {
    return <p className="text-sm text-muted-foreground py-12 text-center">No payments in this category.</p>;
  }
  return (
    <div className="space-y-3">
      {payments.map(p => (
        <Card key={p.id} className="p-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0 flex-1">
              {p.receipt_url ? (
                <img src={p.receipt_url} alt="Receipt" className="w-14 h-14 rounded-lg object-cover border border-border shrink-0" />
              ) : (
                <div className="w-14 h-14 rounded-lg bg-secondary flex items-center justify-center shrink-0">
                  <FileImage className="w-5 h-5 text-muted-foreground" />
                </div>
              )}
              <div className="min-w-0">
                <p className="font-medium text-foreground truncate">{p.tenant_name}</p>
                <p className="text-sm text-muted-foreground truncate">{p.property_name} · {p.month}</p>
                {showReason && p.rejection_reason && (
                  <p className="text-xs text-red-500 mt-1 truncate">Reason: {p.rejection_reason}</p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <div className="text-right">
                <p className="font-semibold">${(p.amount || 0).toLocaleString()}</p>
                <Badge variant={p.status === 'approved' ? 'default' : p.status === 'pending' ? 'secondary' : 'destructive'} className="capitalize mt-0.5">
                  {p.status}
                </Badge>
              </div>
              {onReview && p.status === 'pending' && (
                <Button size="sm" variant="outline" onClick={() => onReview(p)}>Review</Button>
              )}
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}