import React from 'react';
import { ShieldCheck, Cpu, Clock } from 'lucide-react';

const FEATURES = [
  {
    icon: Clock,
    title: 'Exact Timestamp Trimming',
    description:
      'Pick exact HH:MM:SS start and end points or use the timeline slider to isolate the exact moment you need.',
  },
  {
    icon: Cpu,
    title: 'Powered by FastAPI & FFmpeg',
    description:
      'All video cutting runs on the backend using FFmpeg with real progress reporting, preserving audio sync and aspect ratio.',
  },
  {
    icon: ShieldCheck,
    title: 'Responsible & Secure',
    description:
      'Validates URLs server-side, stores clips temporarily with automatic cleanup, and supports direct file uploads as a fallback.',
  },
];

export default function AboutSection() {
  return (
    <section
      id="about"
      className="mt-16 border-t border-slate-200 pt-12 pb-16 dark:border-zinc-800/80"
    >
      <div className="mb-8 text-center">
        <h2 className="text-xl font-semibold text-slate-900 sm:text-2xl dark:text-white">
          How It Works
        </h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600 dark:text-zinc-400">
          A clean, beginner-friendly workflow for trimming videos you own or have permission to
          edit.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, description }) => (
          <div
            key={title}
            className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-[#12141c]"
          >
            <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400">
              <Icon className="h-4.5 w-4.5" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
              {description}
            </p>
          </div>
        ))}
      </div>

      <p className="mt-10 text-center text-xs text-slate-500 dark:text-zinc-500">
        Clipora • Your Video. Your Moment. Your Clip. Please respect YouTube&apos;s Terms of Service
        and applicable copyright laws.
      </p>
    </section>
  );
}
