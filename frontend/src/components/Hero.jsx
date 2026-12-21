import React from 'react';
import { Sparkles } from 'lucide-react';

export default function Hero() {
  return (
    <section id="home" className="pt-12 pb-8 text-center sm:pt-16 sm:pb-10">
      <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-violet-500/25 bg-violet-500/10 px-3.5 py-1 text-xs font-medium text-violet-700 dark:text-violet-300">
        <Sparkles className="h-3.5 w-3.5" />
        <span>YouTube Videos • Uploaded Videos • Instant Downloads</span>
      </div>

      <h1 className="mx-auto max-w-2xl text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl dark:text-white">
        Clipora
      </h1>

      <p className="mx-auto mt-2.5 text-lg font-medium text-violet-600 sm:text-xl dark:text-violet-400">
        Your Video. Your Moment. Your Clip.
      </p>

      <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-slate-600 dark:text-zinc-400">
        Trim YouTube videos or your own uploaded videos. Choose your timestamps, create the
        perfect clip, and download it in seconds.
      </p>
    </section>
  );
}
