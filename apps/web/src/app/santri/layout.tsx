import type { ReactNode } from "react";
import { PenyaringSantri } from "./PenyaringSantri";

export default function LayoutSantri({ children }: { children: ReactNode }) {
  return <PenyaringSantri>{children}</PenyaringSantri>;
}
