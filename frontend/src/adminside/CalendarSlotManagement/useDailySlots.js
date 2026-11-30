import { useCallback, useState, useEffect } from "react";
import { fetchAdminAppointments } from "../../services/appointments.js";

const key = (time) => String(time ?? "").trim().toUpperCase().replace(/\s+/g, " ");

const minutes = (time) => {
  const m = String(time).match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!m) return 0;
  return ((Number(m[1]) % 12) + (m[3].toUpperCase() === "PM" ? 12 : 0)) * 60 + Number(m[2]);
};

const isCancelled = (row) => /^cancel+ed$/i.test(String(row.status ?? "").trim());

function countBookings(rows, date) {
  const counts = {};
  rows.forEach((row) => {
    if (row.date !== date || row.type === "Walk-in" || isCancelled(row)) return;
    counts[key(row.time)] = (counts[key(row.time)] || 0) + 1;
  });
  return counts;
}
/* FIXED: Single unified hook entry tracking dynamic office parameters safely */
export default function useDailySlots({ template, rows, selectedDate, officeCode = "BAU" }) {
  const [overrides, setOverrides] = useState({});

  const [baseline] = useState(() => {
    const counts = countBookings(rows, selectedDate);
    const byTime = {};
    template.forEach((s) => {
      byTime[key(s.time)] = Math.max(0, (s.booked || 0) - (counts[key(s.time)] || 0));
    });
    return { date: selectedDate, byTime };
  });

  const slotsFor = useCallback((date) => {
    const weekend = [0, 6].includes(new Date(`${date}T00:00:00`).getDay());
    const base = overrides[date] ?? template.map(({ time, capacity, closed }) => ({ time, capacity, closed: closed || weekend }));
    const counts = countBookings(rows, date);
    return base.map((s) => ({
      ...s,
      booked: (counts[key(s.time)] || 0) + (baseline.date === date ? baseline.byTime[key(s.time)] || 0 : 0),
    }));
  }, [overrides, template, rows, baseline]);

  const slots = slotsFor(selectedDate);

  const setSlots = (updater) => {
    const next = typeof updater === "function" ? updater(slots) : updater;
    const stored = next
      .map(({ time, capacity, closed }) => ({ time, capacity, closed }))
      .sort((a, b) => minutes(a.time) - minutes(b.time));
    setOverrides((old) => ({ ...old, [selectedDate]: stored }));
  };

  const dayStatus = (date) => {
    const list = slotsFor(date);
    const usable = list.filter((s) => !s.closed && s.capacity > 0);
    if (!usable.length) return "closed";
    return usable.every((s) => s.booked >= s.capacity) ? "full" : "open";
  };

  return { slots, setSlots, dayStatus };
}