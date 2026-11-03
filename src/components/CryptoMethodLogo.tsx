import oxapayOfficialIcon from "@/assets/oxapay-official-icon.png.asset.json";

/* Official-style brand marks for crypto payment methods (brand colors are part of the logos). */

function BinanceMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 126 126" className={className} aria-hidden>
      <g fill="#F3BA2F">
        <path d="M38.2 53 63 28.2 87.8 53l14.4-14.4L63 0 23.8 38.6z" />
        <path d="M0 63l14.4-14.4L28.8 63 14.4 77.4z" />
        <path d="M38.2 73 63 97.8 87.8 73l14.4 14.4L63 126 23.8 87.4z" />
        <path d="M97.2 63l14.4-14.4L126 63l-14.4 14.4z" />
        <path d="M77.6 63 63 48.4 52.2 59.2 51 60.4 48.4 63 63 77.6z" />
      </g>
    </svg>
  );
}

function TetherMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <circle cx="32" cy="32" r="32" fill="#26A17B" />
      <path
        fill="#fff"
        d="M35.6 34.9v0c-.2 0-1.3.1-3.7.1-1.9 0-3.3-.1-3.8-.1-7.4-.3-12.9-1.6-12.9-3.1s5.5-2.8 12.9-3.1v5c.5 0 1.9.1 3.8.1 2.3 0 3.5-.1 3.7-.1v-5c7.4.3 12.9 1.6 12.9 3.1s-5.5 2.8-12.9 3.1zm0-6.8v-4.5h10.3V16.8H18.1v6.8h10.3v4.5c-8.4.4-14.7 2-14.7 4s6.3 3.6 14.7 4V50h7.2V36.1c8.3-.4 14.6-2 14.6-4s-6.3-3.6-14.6-4z"
      />
    </svg>
  );
}

function TronMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <circle cx="16" cy="16" r="16" fill="#EF0027" />
      <path
        fill="#fff"
        d="M21.9 9.3 7.5 6.7l7.6 19.1 10.6-12.9-3.8-3.6zm-.2 1.1 2.2 2.1-6 1.1 3.8-3.2zm-5.1 2.9-6.3-5.2 10.3 1.9-4 3.3zm-.5.9-1 8.4L9.6 9l5.5 4.6.5.1zm1 .4 6.6-1.2-7.6 9.2 1-8z"
      />
    </svg>
  );
}

export function CryptoMethodLogo({ id }: { id: string }) {
  if (id === "binance") {
    return (
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-border bg-background">
        <BinanceMark className="h-6 w-6" />
      </span>
    );
  }
  if (id === "oxapay") {
    return (
      <img
        src={oxapayOfficialIcon.url}
        alt="OxaPay logo"
        width={48}
        height={48}
        decoding="async"
        className="h-12 w-12 shrink-0 object-contain"
      />
    );
  }
  if (id === "quickcash") {
    return (
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-black text-primary-foreground" aria-hidden>
        QC
      </span>
    );
  }
  const badge = id === "usdt_bep20" ? "bep" : "trc";
  return (
    <span className="relative h-12 w-12 shrink-0">
      <TetherMark className="h-12 w-12 rounded-full ring-2 ring-border" />
      <span className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full bg-background ring-2 ring-background">
        {badge === "bep" ? <BinanceMark className="h-3.5 w-3.5" /> : <TronMark className="h-6 w-6" />}
      </span>
    </span>
  );
}

export function CryptoMethodTitle({ id, label }: { id: string; label: string }) {
  if (id === "binance") {
    return (
      <span className="block break-words text-base font-bold leading-tight">
        <span className="text-warning">Binance</span> Pay
      </span>
    );
  }
  return <span className="block break-words text-base font-bold leading-tight">{label.replace("·", "-").replace("-20", "20").replace("BEP-", "BEP").replace("TRC-", "TRC")}</span>;
}
