import React from "react";
import { cn } from "../lib/utils";

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
}

export function Card({ className, children, ...props }: CardProps) {
  return (
    <div className={cn("bg-white/90 border border-slate-200 shadow-[0_1px_3px_rgba(0,0,0,0.05)] rounded-xl p-4", className)} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({ className, children, ...props }: CardProps) {
  return (
    <h3 className={cn("text-sm font-bold text-slate-800 mb-4", className)} {...props}>
      {children}
    </h3>
  );
}
