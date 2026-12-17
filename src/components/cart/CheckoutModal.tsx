import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useCart } from "../../context/CartContext";
import { useCheckout } from "../../hooks/queries";
import { apiErrorMessage, type ApiOrderDTO } from "../../lib/api";
import type { CartItem } from "../../types";
import { sizedImage } from "../../utils/image";
import { formatPrice } from "../../utils/format";
import { Icon } from "../ui/Icon";
import { Placeholder } from "../ui/Placeholder";
import { CardPreview, type CardField } from "./CardPreview";

/** Test card that always works (same number Stripe uses in test mode). */
const TEST_CARD = "4242 4242 4242 4242";
/** Test card that is always declined, to show the error state. */
const DECLINED_CARD = "4000 0000 0000 0002";
/** How long the fake bank "thinks", in ms. */
const FAKE_DELAY_MS = 1800;

type Step = "pay" | "processing" | "done";

interface Props {
  open: boolean;
  totalCents: number;
  onClose: () => void;
}

/**
 * Fake payment gateway shown when you press "Checkout".
 *
 * Nothing is charged and the card data never leaves the browser: we only
 * check the format, wait a bit like a real bank would, and then ask the
 * API to create the order. At the end it shows "Order completed" with a
 * link to the orders page.
 */
export function CheckoutModal({ open, totalCents, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const { items } = useCart();
  const navigate = useNavigate();
  const checkout = useCheckout();
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [step, setStep] = useState<Step>("pay");
  const [name, setName] = useState("");
  const [card, setCard] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvc, setCvc] = useState("");
  const [error, setError] = useState<string | null>(null);
  // The field being typed in, to highlight it on the card drawing.
  const [focused, setFocused] = useState<CardField>(null);
  const [order, setOrder] = useState<ApiOrderDTO | null>(null);
  // Copy of the bag lines, for the photos (the bag is emptied after paying).
  const [paidItems, setPaidItems] = useState<CartItem[]>([]);
  // The total is saved on open: after paying, the cart is empty (0 €).
  const [paidCents, setPaidCents] = useState(totalCents);

  // Open and close the native <dialog> when `open` changes.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setStep("pay");
      setError(null);
      setPaidCents(totalCents);
      dialog.showModal();
    }
    if (!open && dialog.open) dialog.close();
  }, [open, totalCents]);

  // While the fake bank is working, the modal can't be closed.
  const handleClose = () => {
    if (step === "processing") return;
    onClose();
  };

  const fillTestCard = () => {
    setName("Demo User");
    setCard(TEST_CARD);
    setExpiry("12/30");
    setCvc("123");
    setError(null);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const formError = checkCard(name, card, expiry, cvc);
    if (formError) {
      setError(t(`checkout.errors.${formError}`));
      return;
    }

    setError(null);
    setPaidItems(items);
    setStep("processing");

    window.setTimeout(() => {
      if (digits(card) === digits(DECLINED_CARD)) {
        setError(t("checkout.errors.declined"));
        setStep("pay");
        return;
      }

      checkout.mutate(undefined, {
        onSuccess: (order) => {
          setOrder(order);
          setCard("");
          setCvc("");
          setStep("done");
        },
        onError: (apiError) => {
          setError(apiErrorMessage(apiError) ?? t("cart.failed"));
          setStep("pay");
        },
      });
    }, FAKE_DELAY_MS);
  };

  // Focus / blur handlers for one field.
  const track = (field: CardField) => ({
    onFocus: () => setFocused(field),
    onBlur: () => setFocused(null),
  });

  const goToOrders = () => {
    onClose();
    navigate("/account/orders");
  };

  return (
    <dialog
      ref={dialogRef}
      className="checkout-modal"
      aria-labelledby="checkout-title"
      onCancel={(e) => {
        // Escape key: same rule as the close button.
        e.preventDefault();
        handleClose();
      }}
      onClick={(e) => {
        // Click on the dark area around the box closes it.
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      {step === "done" && order ? (
        <div className="checkout-done">
          <div className="checkout-check" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </div>
          <h2 id="checkout-title">{t("checkout.done.title")}</h2>
          <p className="checkout-lead">{t("checkout.done.lead")}</p>

          {/* Small receipt of the order that was just created. */}
          <div className="checkout-receipt">
            <div className="checkout-receipt-head">
              <div className="checkout-thumbs">
                {paidItems.slice(0, 3).map((item) => (
                  <div key={`${item.id}-${item.size}-${item.colorHex}`} className="thumb">
                    <Placeholder palette={item.palette} corner={false} img={sizedImage(item.img, 200)} />
                  </div>
                ))}
              </div>
              <div>
                <div className="checkout-label">{t("checkout.done.order")}</div>
                <div className="checkout-number">#{order.number}</div>
              </div>
            </div>
            <dl className="checkout-rows">
              <div>
                <dt>{t("checkout.done.date")}</dt>
                <dd>{formatDay(order.paid_at ?? order.created_at, i18n.language)}</dd>
              </div>
              <div>
                <dt>{t("checkout.done.pieces")}</dt>
                <dd>{order.items.reduce((sum, item) => sum + item.quantity, 0)}</dd>
              </div>
              <div>
                <dt>{t("checkout.done.status")}</dt>
                <dd className="checkout-paid">
                  <span className="dot" aria-hidden="true" />
                  {t("checkout.done.paid")}
                </dd>
              </div>
              <div>
                <dt>{t("cart.shipping")}</dt>
                <dd>{order.shipping_cents > 0 ? formatPrice(order.shipping_cents / 100) : t("cart.free")}</dd>
              </div>
              <div className="checkout-total">
                <dt>{t("cart.total")}</dt>
                <dd>{formatPrice(order.total_cents / 100)}</dd>
              </div>
            </dl>
          </div>

          <p className="checkout-dim">{t("checkout.done.hint")}</p>
          <div className="checkout-actions">
            <button type="button" className="btn" onClick={onClose}>
              {t("checkout.done.continue")}
            </button>
            <button type="button" className="btn btn-primary" onClick={goToOrders}>
              {t("checkout.done.orders")} <Icon.Arrow />
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="checkout-pay">
          <div className="checkout-head">
            <h2 id="checkout-title">{t("checkout.title")}</h2>
            <button
              type="button"
              className="drawer-close"
              onClick={handleClose}
              disabled={step === "processing"}
            >
              {t("cart.close")}
            </button>
          </div>

          <div className="checkout-grid">
            <div className="checkout-side">
              <CardPreview number={card} name={name} expiry={expiry} cvc={cvc} focused={focused} />
              <div className="checkout-summary">
                <span>{t("checkout.totalLabel")}</span>
                <strong>{formatPrice(paidCents / 100)}</strong>
              </div>
            </div>

            <div className="checkout-main">
              <div className="checkout-test">
                <span>{t("checkout.testMode")}</span>
                <button type="button" onClick={fillTestCard} disabled={step === "processing"}>
                  {t("checkout.fillTest")}
                </button>
              </div>

              {/* autoComplete="off": we don't want the browser to fill in a real card. */}
              <fieldset disabled={step === "processing"} className="checkout-fields">
                <label>
                  <span>{t("checkout.name")}</span>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value.slice(0, 26))}
                    autoComplete="off"
                    required
                    {...track("name")}
                  />
                </label>
                <label>
                  <span>{t("checkout.card")}</span>
                  <input
                    value={card}
                    onChange={(e) => setCard(formatCard(e.target.value))}
                    {...track("card")}
                    inputMode="numeric"
                    placeholder="4242 4242 4242 4242"
                    autoComplete="off"
                  />
                </label>
                <div className="checkout-row">
                  <label>
                    <span>{t("checkout.expiry")}</span>
                    <input
                      value={expiry}
                      onChange={(e) => setExpiry(formatExpiry(e.target.value))}
                      {...track("expiry")}
                      inputMode="numeric"
                      placeholder={t("checkout.expiryHint")}
                      autoComplete="off"
                    />
                  </label>
                  <label>
                    <span>CVC</span>
                    <input
                      value={cvc}
                      onChange={(e) => setCvc(digits(e.target.value).slice(0, 4))}
                      {...track("cvc")}
                      inputMode="numeric"
                      placeholder="123"
                      autoComplete="off"
                    />
                  </label>
                </div>
              </fieldset>

              {error && (
                <p className="checkout-error" role="alert">
                  {error}
                </p>
              )}

              <button type="submit" className="btn-checkout" disabled={step === "processing"}>
                {step === "processing" ? (
                  <>
                    <span className="checkout-spinner" aria-hidden="true" /> {t("checkout.processing")}
                  </>
                ) : (
                  <>
                    {t("checkout.pay", {
                      amount: formatPrice(paidCents / 100),
                    })}{" "}
                    <Icon.Arrow />
                  </>
                )}
              </button>
              <p className="checkout-dim checkout-note">
                {t("checkout.declinedHint", { card: DECLINED_CARD })}
              </p>
            </div>
          </div>
        </form>
      )}
    </dialog>
  );
}

/** "2026-12-17T10:00:00Z" → "17 dic 2026" */
function formatDay(value: string | null, language: string): string {
  const date = value ? new Date(value) : new Date();
  return new Intl.DateTimeFormat(language, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

/** Only the numbers of a text. */
function digits(value: string): string {
  return value.replace(/\D/g, "");
}

/** "4242424242424242" → "4242 4242 4242 4242" */
function formatCard(value: string): string {
  return digits(value)
    .slice(0, 16)
    .replace(/(\d{4})(?=\d)/g, "$1 ");
}

/** "1230" → "12/30" */
function formatExpiry(value: string): string {
  const d = digits(value).slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
}

/** Returns the name of the first problem with the card, or null if it looks fine. */
function checkCard(name: string, card: string, expiry: string, cvc: string): string | null {
  if (!name.trim()) return "name";
  if (digits(card).length !== 16) return "card";

  const [month, year] = expiry.split("/").map(Number);
  if (!month || month > 12 || !year) return "expiry";
  // The card is valid until the end of that month.
  const endOfMonth = new Date(2000 + year, month, 1);
  if (endOfMonth <= new Date()) return "expired";

  if (digits(cvc).length < 3) return "cvc";
  return null;
}
