"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

type Kelas = "semua" | number;
type Penyaring = {
  pencarian: string;
  setPencarian: (nilai: string) => void;
  filterKelas: Kelas;
  setFilterKelas: (nilai: Kelas) => void;
};

const Konteks = createContext<Penyaring | null>(null);

/** Dipertahankan selama berpindah daftar ↔ detail; tidak menyimpan nama
 * santri ke URL, localStorage, atau penyimpanan lintas sesi. */
export function PenyaringSantri({ children }: { children: ReactNode }) {
  const [pencarian, setPencarian] = useState("");
  const [filterKelas, setFilterKelas] = useState<Kelas>("semua");
  return (
    <Konteks.Provider value={{ pencarian, setPencarian, filterKelas, setFilterKelas }}>
      {children}
    </Konteks.Provider>
  );
}

export function usePenyaringSantri() {
  const konteks = useContext(Konteks);
  if (!konteks) throw new Error("Penyaring Santri belum tersedia");
  return konteks;
}
