import React, { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];

export default function LeaseCalendar({ leases = [] }) {
  const today = new Date();
  const [current, setCurrent] = useState({ year: today.getFullYear(), month: today.getMonth() });

  const prev = () => setCurrent(c => {
    const m = c.month === 0 ? 11 : c.month - 1;
    const y = c.month === 0 ? c.year - 1 : c.year;
    return { year: y, month: m };
  });
  const next = () => setCurrent(c => {
    const m = c.month === 11 ? 0 : c.month + 1;
    const y = c.month === 11 ? c.year + 1 : c.year;
    return { year: y, month: m };
  });

  const firstDay = new Date(current.year, current.month, 1).getDay();
  const daysInMonth = new Date(current.year, current.month + 1, 0).getDate();

  // Build event map: day -> list of events
  const eventMap = {};
  const addEvent = (day, event) => {
    if (!eventMap[day]) eventMap[day] = [];
    eventMap[day].push(event);
  };

  leases.forEach(lease => {
    // Lease expiry
    if (lease.end_date) {
      const d = new Date(lease.end_date);
      if (d.getFullYear() === current.year && d.getMonth() === current.month) {
        addEvent(d.getDate(), { type: 'expiry', label: `${lease.property_name || 'Lease'} expires`, color: 'red' });
      }
    }
    // Lease start
    if (lease.start_date) {
      const d = new Date(lease.start_date);
      if (d.getFullYear() === current.year && d.getMonth() === current.month) {
        addEvent(d.getDate(), { type: 'start', label: `${lease.property_name || 'Lease'} starts`, color: 'green' });
      }
    }
    // Rent due: 1st of month if lease is active during this month
    if (lease.start_date && lease.end_date && lease.status === 'active') {
      const start = new Date(lease.start_date);
      const end = new Date(lease.end_date);
      const thisMonth = new Date(current.year, current.month, 1);
      if (thisMonth >= new Date(start.getFullYear(), start.getMonth(), 1) &&
          thisMonth <= new Date(end.getFullYear(), end.getMonth(), 1)) {
        addEvent(1, { type: 'rent', label: `Rent due: ${lease.property_name || 'Property'}`, color: 'blue' });
      }
    }
  });

  // Gather upcoming events (next 60 days) for the list below
  const upcoming = [];
  leases.forEach(lease => {
    if (lease.end_date) {
      const d = new Date(lease.end_date);
      const diff = Math.ceil((d - today) / (1000 * 60 * 60 * 24));
      if (diff >= 0 && diff <= 60) {
        upcoming.push({ date: lease.end_date, label: `${lease.property_name || 'Lease'} expires`, color: 'red', diff });
      }
    }
    // Next rent due (1st of next unpaid month)
    if (lease.status === 'active' && lease.end_date) {
      const rentDate = new Date(current.year, current.month, 1);
      const diff = Math.ceil((rentDate - today) / (1000 * 60 * 60 * 24));
      if (diff >= 0 && diff <= 60) {
        upcoming.push({ date: `${current.year}-${String(current.month + 1).padStart(2,'0')}-01`, label: `Rent due: ${lease.property_name || 'Property'}`, color: 'blue', diff });
      }
    }
  });
  upcoming.sort((a, b) => a.diff - b.diff);
  // Deduplicate by label+date
  const seen = new Set();
  const uniqueUpcoming = upcoming.filter(e => {
    const key = e.label + e.date;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const colorClass = {
    red: 'bg-red-100 text-red-700',
    green: 'bg-emerald-100 text-emerald-700',
    blue: 'bg-blue-100 text-blue-700',
  };
  const dotClass = { red: 'bg-red-500', green: 'bg-emerald-500', blue: 'bg-blue-500' };

  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const isToday = (d) => d === today.getDate() && current.month === today.getMonth() && current.year === today.getFullYear();

  return (
    <Card className="p-6">
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2">
          <CalendarDays className="w-5 h-5 text-primary" />
          <h2 className="font-heading font-semibold text-lg">Lease & Rent Calendar</h2>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={prev} className="p-1.5 rounded-lg hover:bg-secondary transition-colors"><ChevronLeft className="w-4 h-4" /></button>
          <span className="text-sm font-medium w-36 text-center">{MONTHS[current.month]} {current.year}</span>
          <button onClick={next} className="p-1.5 rounded-lg hover:bg-secondary transition-colors"><ChevronRight className="w-4 h-4" /></button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 mb-4 text-xs">
        <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-blue-500 inline-block" />Rent Due</span>
        <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />Lease Start</span>
        <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-red-500 inline-block" />Lease Expiry</span>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-7 gap-px bg-border rounded-xl overflow-hidden border border-border">
        {DAYS.map(d => (
          <div key={d} className="bg-secondary/60 py-2 text-center text-xs font-semibold text-muted-foreground">{d}</div>
        ))}
        {cells.map((day, i) => (
          <div key={i} className={`bg-card min-h-[68px] p-1.5 relative ${day && isToday(day) ? 'ring-2 ring-primary ring-inset' : ''}`}>
            {day && (
              <>
                <span className={`text-xs font-medium block mb-1 w-6 h-6 flex items-center justify-center rounded-full ${isToday(day) ? 'bg-primary text-primary-foreground' : 'text-foreground'}`}>
                  {day}
                </span>
                <div className="space-y-0.5">
                  {(eventMap[day] || []).slice(0, 2).map((ev, ei) => (
                    <div key={ei} className={`text-[10px] px-1 py-0.5 rounded truncate font-medium ${colorClass[ev.color]}`}>
                      {ev.label}
                    </div>
                  ))}
                  {(eventMap[day] || []).length > 2 && (
                    <div className="text-[10px] text-muted-foreground px-1">+{eventMap[day].length - 2} more</div>
                  )}
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      {/* Upcoming events list */}
      {uniqueUpcoming.length > 0 && (
        <div className="mt-5">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Upcoming (next 60 days)</p>
          <div className="space-y-1.5">
            {uniqueUpcoming.slice(0, 5).map((ev, i) => (
              <div key={i} className="flex items-center gap-3 text-sm">
                <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass[ev.color]}`} />
                <span className="text-muted-foreground shrink-0 text-xs w-20">{ev.date}</span>
                <span className="font-medium truncate">{ev.label}</span>
                <Badge variant="outline" className="ml-auto shrink-0 text-xs">
                  {ev.diff === 0 ? 'Today' : `${ev.diff}d`}
                </Badge>
              </div>
            ))}
          </div>
        </div>
      )}

      {leases.length === 0 && (
        <p className="text-sm text-muted-foreground text-center py-6">No active leases to display.</p>
      )}
    </Card>
  );
}