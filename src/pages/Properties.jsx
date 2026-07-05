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
import { Plus, Pencil, Trash2, MapPin, Home, Building2 } from 'lucide-react';

const emptyForm = {
  name: '', address: '', property_type: 'residential', monthly_rent: '',
  bedrooms: '', bathrooms: '', size_sqft: '', description: '', status: 'available', image_url: ''
};

export default function Properties() {
  const { user } = useAuth();
  const isOwner = user?.role === 'admin';
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => { loadProperties(); }, []);

  const loadProperties = async () => {
    try {
      const data = await apiClient.entities.Property.list();
      setProperties(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const openCreate = () => { setEditing(null); setForm(emptyForm); setDialogOpen(true); };
  const openEdit = (prop) => { setEditing(prop); setForm({ ...prop }); setDialogOpen(true); };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await apiClient.integrations.Core.UploadFile({ file });
      setForm(f => ({ ...f, image_url: file_url }));
    } catch (e) {
      console.error('Upload error:', e);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        monthly_rent: Number(form.monthly_rent) || 0,
        bedrooms: form.bedrooms ? Number(form.bedrooms) : null,
        bathrooms: form.bathrooms ? Number(form.bathrooms) : null,
        size_sqft: form.size_sqft ? Number(form.size_sqft) : null,
      };
      if (editing) {
        await apiClient.entities.Property.update(editing.id, payload);
      } else {
        await apiClient.entities.Property.create(payload);
      }
      setDialogOpen(false);
      loadProperties();
    } catch (e) {
      console.error('Submit error:', e);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this property?')) return;
    await apiClient.entities.Property.delete(id);
    loadProperties();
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
          <h1 className="text-2xl lg:text-3xl font-heading font-bold">Properties</h1>
          <p className="text-muted-foreground mt-1">Manage your property portfolio</p>
        </div>
        {isOwner && <Button onClick={openCreate}><Plus className="w-4 h-4 mr-1" /> Add Property</Button>}
      </div>

      {properties.length === 0 ? (
        <Card className="p-12 text-center">
          <Building2 className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
          <p className="text-muted-foreground">No properties yet.{isOwner && ' Click "Add Property" to get started.'}</p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {properties.map(prop => (
            <Card key={prop.id} className="overflow-hidden group">
              <div className="aspect-video bg-secondary relative overflow-hidden">
                {prop.image_url ? (
                  <img src={prop.image_url} alt={prop.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Home className="w-10 h-10 text-muted-foreground/30" />
                  </div>
                )}
                <div className="absolute top-3 right-3">
                  <Badge variant={prop.status === 'leased' ? 'default' : 'secondary'} className="capitalize">{prop.status}</Badge>
                </div>
              </div>
              <div className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-foreground truncate">{prop.name}</h3>
                    <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1 truncate">
                      <MapPin className="w-3 h-3 shrink-0" /> {prop.address}
                    </p>
                  </div>
                  <span className="text-lg font-bold text-primary shrink-0">${(prop.monthly_rent || 0).toLocaleString()}</span>
                </div>
                <div className="flex items-center gap-3 mt-3 text-xs text-muted-foreground">
                  <Badge variant="outline" className="capitalize">{prop.property_type}</Badge>
                  {prop.bedrooms ? <span>{prop.bedrooms} bed</span> : null}
                  {prop.bathrooms ? <span>{prop.bathrooms} bath</span> : null}
                  {prop.size_sqft ? <span>{prop.size_sqft} sqft</span> : null}
                </div>
                {isOwner && (
                  <div className="flex gap-2 mt-4">
                    <Button variant="outline" size="sm" onClick={() => openEdit(prop)} className="flex-1">
                      <Pencil className="w-3.5 h-3.5 mr-1" /> Edit
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => handleDelete(prop.id)} className="text-destructive hover:text-destructive">
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Property' : 'Add Property'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label>Property Name</Label>
              <Input value={form.name || ''} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required placeholder="e.g. Sunset Apartments" />
            </div>
            <div>
              <Label>Address</Label>
              <Input value={form.address || ''} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} required placeholder="123 Main St, City, State" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Type</Label>
                <Select value={form.property_type} onValueChange={v => setForm(f => ({ ...f, property_type: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="residential">Residential</SelectItem>
                    <SelectItem value="commercial">Commercial</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Monthly Rent ($)</Label>
                <Input type="number" value={form.monthly_rent || ''} onChange={e => setForm(f => ({ ...f, monthly_rent: e.target.value }))} required placeholder="2500" />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <Label>Bedrooms</Label>
                <Input type="number" value={form.bedrooms || ''} onChange={e => setForm(f => ({ ...f, bedrooms: e.target.value }))} placeholder="2" />
              </div>
              <div>
                <Label>Bathrooms</Label>
                <Input type="number" value={form.bathrooms || ''} onChange={e => setForm(f => ({ ...f, bathrooms: e.target.value }))} placeholder="1" />
              </div>
              <div>
                <Label>Sqft</Label>
                <Input type="number" value={form.size_sqft || ''} onChange={e => setForm(f => ({ ...f, size_sqft: e.target.value }))} placeholder="1200" />
              </div>
            </div>
            <div>
              <Label>Status</Label>
              <Select value={form.status} onValueChange={v => setForm(f => ({ ...f, status: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="available">Available</SelectItem>
                  <SelectItem value="leased">Leased</SelectItem>
                  <SelectItem value="maintenance">Maintenance</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Description</Label>
              <Textarea value={form.description || ''} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={3} placeholder="Additional details about the property..." />
            </div>
            <div>
              <Label>Property Image</Label>
              <Input type="file" accept="image/*" onChange={handleImageUpload} disabled={uploading} />
              {uploading && <p className="text-xs text-muted-foreground mt-1">Uploading...</p>}
              {form.image_url && <img src={form.image_url} alt="Preview" className="w-full h-32 object-cover rounded-lg mt-2" />}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={submitting || uploading}>
                {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Add Property'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}