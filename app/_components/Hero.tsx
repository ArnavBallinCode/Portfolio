import Link from 'next/link';
import Image from 'next/image';
import { ArrowUpRight, Download, Mail } from 'lucide-react';
import { FaGithub, FaLinkedin } from 'react-icons/fa';
import { site, stats } from '../data/profile';

const Hero = () => (
    <section className="pt-16 pb-20 sm:pt-24">
        <div className="flex items-center gap-4">
            <Image
                src="/Pic.jpeg"
                alt={site.name}
                width={64}
                height={64}
                priority
                className="size-16 rounded-full object-cover ring-1 ring-border"
            />
            <div>
                <p className="font-medium">{site.name}</p>
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span className="relative flex size-2">
                        <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-60 motion-reduce:animate-none" />
                        <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
                    </span>
                    {site.availability}
                </p>
            </div>
        </div>

        <h1 className="mt-10 max-w-xl text-xl font-semibold leading-snug tracking-tight sm:text-2xl">
            I build tools for coding agents, real-time translation systems and ML applications.
        </h1>

        <p className="mt-4 max-w-2xl leading-relaxed text-muted-foreground">
            I created{' '}
            <Link href="/projects/arnstack" className="font-medium text-foreground underline underline-offset-4">
                Arnstack
            </Link>
            , an open-source system that coordinates coding agents from issue
            triage through testing and code review. At FOSSASIA, I also maintain
            Eventyay and built VoxBento for Google Summer of Code 2026.
        </p>
        <p className="mt-3 max-w-2xl leading-relaxed text-muted-foreground">
            I study computer science at IIIT Dharwad (class of 2028) with a
            minor in quantum computing. I previously worked on ML at IISc and
            Poonawalla Fincorp and led our team to third place nationally in
            ISRO&apos;s IROC Grand Challenge.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-2">
            <a
                href={site.resume}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-10 items-center gap-2 rounded-md bg-foreground px-4 text-sm font-medium text-background transition-opacity hover:opacity-90"
            >
                <Download className="size-4" /> Résumé
            </a>
            <a
                href={`mailto:${site.email}`}
                className="inline-flex h-10 items-center gap-2 rounded-md border border-border px-4 text-sm font-medium transition-colors hover:bg-secondary"
            >
                <Mail className="size-4" /> Email me
            </a>
            <a
                href={site.github}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub"
                className="inline-flex size-10 items-center justify-center rounded-md border border-border transition-colors hover:bg-secondary"
            >
                <FaGithub className="size-4" />
            </a>
            <a
                href={site.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="LinkedIn"
                className="inline-flex size-10 items-center justify-center rounded-md border border-border transition-colors hover:bg-secondary"
            >
                <FaLinkedin className="size-4" />
            </a>
        </div>

        <dl className="mt-16 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2">
            {stats.map((stat) => (
                <div key={stat.value} className="bg-background p-5">
                    <dt className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{stat.label}</dt>
                    <dd className="mt-2 text-lg font-semibold tracking-tight">
                        {stat.value}
                    </dd>
                    <dd className="mt-1 text-sm leading-snug text-muted-foreground">
                        {stat.detail}
                    </dd>
                </div>
            ))}
        </dl>

        <a
            href="#projects"
            className="mt-6 inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
            See selected work <ArrowUpRight className="size-3.5 rotate-90" />
        </a>
    </section>
);

export default Hero;
