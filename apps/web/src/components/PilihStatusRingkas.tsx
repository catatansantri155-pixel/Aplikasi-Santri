"use client";

import { LABEL_STATUS, STATUS_KEHADIRAN, type StatusKehadiran } from "@/lib/data/kehadiran";

/** Kontrol ringkas pada HP; pilihan desktop dan aturan simpan tetap sama. */
export default function PilihStatusRingkas({
  label, nilai, nonaktif, onUbah,
}: {
  label: string;
  nilai?: StatusKehadiran;
  nonaktif: boolean;
  onUbah: (status: StatusKehadiran) => void;
}) {
  return (
    <div className={`status-kehadiran-mobile lencana--${nilai ?? "netral"}`}>
      <select
        aria-label={label}
        value={nilai ?? ""}
        disabled={nonaktif}
        style={{ background: "transparent", color: "inherit" }}
        onChange={(e) => {
          const status = e.target.value as StatusKehadiran;
          if (STATUS_KEHADIRAN.includes(status)) onUbah(status);
        }}
      >
        <option value="" disabled>Pilih</option>
        {STATUS_KEHADIRAN.map((status) => (
          <option key={status} value={status}>{LABEL_STATUS[status]}</option>
        ))}
      </select>
    </div>
  );
}
