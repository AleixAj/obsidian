import { useTranslation } from "react-i18next";

/** Which part of the card the user is typing in (it gets highlighted). */
export type CardField = "name" | "card" | "expiry" | "cvc" | null;

interface Props {
  /** Card number as typed, e.g. "4242 42". */
  number: string;
  name: string;
  expiry: string;
  cvc: string;
  focused: CardField;
}

/**
 * A drawing of the credit card that fills in while you type.
 * It turns around to show the back when you type the CVC.
 * Only for show: it is hidden from screen readers (the form has the labels).
 */
export function CardPreview({ number, name, expiry, cvc, focused }: Props) {
  const { t } = useTranslation();
  const typed = number.replace(/\D/g, "");
  const brand = cardBrand(typed);

  // 16 places: the digits typed so far, then dots for the rest.
  const groups = [0, 1, 2, 3].map((group) => [0, 1, 2, 3].map((i) => typed[group * 4 + i] ?? "•"));

  const zone = (field: CardField) => (focused === field ? "card-zone active" : "card-zone");

  return (
    <div className={`card-preview ${focused === "cvc" ? "flipped" : ""}`} aria-hidden="true">
      <div className="card-inner">
        {/* Front */}
        <div className="card-face card-front">
          <div className="card-top">
            <div className="card-logo">
              <img src="/obsidian-logo-96.webp" alt="" width={22} height={22} />
              <span>OBSIDIAN</span>
            </div>
            <span className={`card-brand ${brand ? "show" : ""}`}>{brand ?? ""}</span>
          </div>

          <div className="card-chip">
            <span />
          </div>

          <div className={`${zone("card")} card-number`}>
            {groups.map((group, g) => (
              <span key={g} className="card-group">
                {group.map((char, i) => (
                  // The key changes when the digit changes, so it animates in.
                  <span key={`${i}-${char}`} className={char === "•" ? "card-dot" : "card-digit"}>
                    {char}
                  </span>
                ))}
              </span>
            ))}
          </div>

          <div className="card-bottom">
            <div className={`${zone("name")} card-holder`}>
              <small>{t("checkout.preview.holder")}</small>
              <span>{name.trim() || t("checkout.preview.namePlaceholder")}</span>
            </div>
            <div className={`${zone("expiry")} card-expiry`}>
              <small>{t("checkout.preview.expires")}</small>
              <span>{expiry || t("checkout.expiryHint")}</span>
            </div>
          </div>
        </div>

        {/* Back */}
        <div className="card-face card-back">
          <div className="card-stripe" />
          <div className="card-sign">
            <div className="card-sign-lines" />
            <div className={`${zone("cvc")} card-cvc`}>{cvc || "•••"}</div>
          </div>
          <p className="card-back-text">{t("checkout.preview.back")}</p>
          <img className="card-back-logo" src="/obsidian-logo-96.webp" alt="" width={28} height={28} />
        </div>
      </div>
    </div>
  );
}

/** The card network, guessed from the first digits like real shops do. */
function cardBrand(digits: string): string | null {
  if (/^4/.test(digits)) return "VISA";
  if (/^(5[1-5]|2[2-7])/.test(digits)) return "MASTERCARD";
  if (/^3[47]/.test(digits)) return "AMEX";
  return null;
}
