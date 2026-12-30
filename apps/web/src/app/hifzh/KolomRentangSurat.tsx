"use client";

import PilihCari from "@/components/PilihCari";
import { opsiSurat, opsiSuratSampai } from "@/lib/surat";
import { gayaLabel, gayaMasukan, gayaPetunjuk } from "./gaya";

interface Props {
  surat: string;
  suratSampai: string;
  ayatDari: string;
  ayatSampai: string;
  setSurat: (s: string) => void;
  setSuratSampai: (s: string) => void;
  setAyatDari: (s: string) => void;
  setAyatSampai: (s: string) => void;
  required?: boolean;
}

/** Isian materi yang sama untuk tambah dan koreksi seluruh jenis setoran. */
export default function KolomRentangSurat(p: Props) {
  const kisi = { display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr)", gap: 10 };
  return (
    <div style={{ display: "grid", gap: 10, minWidth: 0 }}>
      <div style={kisi}>
        <label style={gayaLabel}>
          Surat awal
          <PilihCari ariaLabel="Surat awal" required={p.required} nilai={p.surat} onUbah={(s) => {
            p.setSurat(s);
            if (p.suratSampai === s) p.setSuratSampai("");
          }} placeholder="Cari surat…" opsi={opsiSurat(p.surat)} />
        </label>
        <label style={gayaLabel}>
          Ayat dari
          <input type="number" min={1} step={1} inputMode="numeric" value={p.ayatDari} onChange={(e) => p.setAyatDari(e.target.value)} style={gayaMasukan} required={p.required} placeholder="1" />
        </label>
      </div>
      <div style={kisi}>
        <label style={gayaLabel}>
          Surat akhir
          <PilihCari ariaLabel="Surat akhir" nilai={p.suratSampai} onUbah={(s) => p.setSuratSampai(s === p.surat ? "" : s)} placeholder="Sama dengan awal" opsi={opsiSuratSampai(p.suratSampai)} />
        </label>
        <label style={gayaLabel}>
          Ayat sampai
          <input type="number" min={1} step={1} inputMode="numeric" value={p.ayatSampai} onChange={(e) => p.setAyatSampai(e.target.value)} style={gayaMasukan} required={p.required} placeholder="10" />
        </label>
      </div>
      <p style={gayaPetunjuk}>Pilih surat akhir jika setoran berlanjut ke surat lain.</p>
    </div>
  );
}
