'use client'

import React, { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLockBodyScroll } from '@/hooks/useLockBodyScroll'
import { contactForm } from '@/translations'
import {
  hasContactFieldErrors,
  validateContactForm,
  type ContactField,
  type ContactFieldErrors,
  type ContactFormValues,
} from '@/lib/contactFormValidation'
import ContactPrivacyConsent from './ContactPrivacyConsent'
import { ContactHoneypotField } from './ContactHoneypotField'
import { ContactSendSpinner } from './ContactSendingPanel'
import { TurnstileField, isTurnstileSiteKeyConfigured, type TurnstileHandle } from './TurnstileField'
import { PhoneE164Field } from './PhoneE164Field'
import {
  FORM_SUBMIT_CLASS,
  FormPillDivider,
  FormPillShell,
  formPillFieldClass,
  formPillTextareaClass,
  requiredPlaceholder,
} from '@/components/form/FormPills'
import type { ContactFormSource } from '@/lib/contactNotification'
import { trackContactLead } from '@/lib/adsConversion'
import { CONTACT_HONEYPOT_FIELD } from '@/lib/contactHoneypot'
import { TURNSTILE_TOKEN_FIELD } from '@/lib/turnstile'
import {
  contactSubmitErrorMessage,
  postContactForm,
  readContactSubmitErrorBody,
  readContactSubmitTicketId,
} from '@/lib/contactSubmit'

interface ContactModalContextValue {
  open: (source?: ContactFormSource) => void
  close: () => void
}

const ContactModalContext = createContext<ContactModalContextValue>({
  open: () => {},
  close: () => {},
})

/** Opens/closes the global contact form modal from any CTA button. */
export function useContactModal(): ContactModalContextValue {
  return useContext(ContactModalContext)
}

type Status = 'idle' | 'sending' | 'success' | 'error'

export function ContactModalProvider({
  locale,
  children,
}: {
  locale: string
  children: React.ReactNode
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [source, setSource] = useState<ContactFormSource>('contact')

  const open = useCallback((nextSource: ContactFormSource = 'contact') => {
    setSource(nextSource === 'order' ? 'order' : 'contact')
    setIsOpen(true)
  }, [])
  const close = useCallback(() => setIsOpen(false), [])

  return (
    <ContactModalContext.Provider value={{ open, close }}>
      {children}
      {isOpen && <ContactModal locale={locale} source={source} onClose={close} />}
    </ContactModalContext.Provider>
  )
}

function ContactModal({
  locale,
  source,
  onClose,
}: {
  locale: string
  source: ContactFormSource
  onClose: () => void
}) {
  const t = (field: Record<string, string>) => field[locale] || field['en']
  const form = contactForm
  const isRtl = locale === 'he'
  const titleId = useId()
  const errorId = useId()

  const [status, setStatus] = useState<Status>('idle')
  const [submitError, setSubmitError] = useState('')
  const [ticketId, setTicketId] = useState('')
  const [values, setValues] = useState<ContactFormValues>({ name: '', email: '', phone: '', message: '' })
  const [fieldErrors, setFieldErrors] = useState<ContactFieldErrors>({})
  const [privacyConsent, setPrivacyConsent] = useState(false)
  const [consentError, setConsentError] = useState(false)
  const [turnstileToken, setTurnstileToken] = useState('')
  const turnstileRef = useRef<TurnstileHandle>(null)
  const firstFieldRef = useRef<HTMLInputElement | null>(null)
  const submittingRef = useRef(false)

  useEffect(() => {
    try {
      const draft = sessionStorage.getItem('erythro_order_draft')
      if (draft) {
        setValues((v) => ({ ...v, message: draft }))
        sessionStorage.removeItem('erythro_order_draft')
      }
    } catch {
      /* ignore */
    }
  }, [])

  useLockBodyScroll(true)

  // Close on Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    firstFieldRef.current?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  const fieldErrorMessage = (field: ContactField) => {
    const err = fieldErrors[field]
    if (!err) return undefined
    return err === 'invalid' ? t(form.emailInvalid) : t(form.fieldRequired)
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const name = e.target.name as ContactField
    setValues((v) => ({ ...v, [name]: e.target.value }))
    if (fieldErrors[name]) {
      setFieldErrors((prev) => {
        const next = { ...prev }
        delete next[name]
        return next
      })
    }
    if (status === 'error') {
      setStatus('idle')
      setSubmitError('')
    }
  }

  const handlePhoneChange = (next: string) => {
    setValues((v) => ({ ...v, phone: next }))
    if (status === 'error') {
      setStatus('idle')
      setSubmitError('')
    }
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (submittingRef.current || status === 'sending') return

    const nextFieldErrors = validateContactForm(values)
    setFieldErrors(nextFieldErrors)
    if (!privacyConsent) setConsentError(true)
    else setConsentError(false)

    if (hasContactFieldErrors(nextFieldErrors) || !privacyConsent) return
    if (isTurnstileSiteKeyConfigured() && !turnstileToken) {
      setSubmitError(t(form.captchaFailed))
      setStatus('error')
      return
    }

    const honeypot =
      (e.currentTarget.elements.namedItem(CONTACT_HONEYPOT_FIELD) as HTMLInputElement | null)?.value ?? ''

    submittingRef.current = true
    setStatus('sending')
    setSubmitError('')
    try {
      const res = await postContactForm({
        ...values,
        [CONTACT_HONEYPOT_FIELD]: honeypot,
        [TURNSTILE_TOKEN_FIELD]: turnstileToken,
        locale,
        privacyConsent: true,
        source,
      })
      if (!res.ok) {
        const errPayload = await readContactSubmitErrorBody(res)
        setSubmitError(
          contactSubmitErrorMessage(res.status, errPayload, {
            error: t(form.error),
            rateLimited: t(form.rateLimited),
            captchaFailed: t(form.captchaFailed),
          }),
        )
        setStatus('error')
        return
      }
      const payload = (await res.json().catch(() => null)) as {
        submissionId?: number | string
        ticketId?: string
        ownLead?: boolean
      } | null
      const resolvedTicket = readContactSubmitTicketId(payload) || ''
      const leadId = payload?.submissionId != null ? String(payload.submissionId) : resolvedTicket
      if (leadId) trackContactLead(leadId, source, { ownLead: payload?.ownLead })
      setTicketId(resolvedTicket)
      setStatus('success')
      setValues({ name: '', email: '', phone: '', message: '' })
      setFieldErrors({})
      setPrivacyConsent(false)
    } catch {
      setSubmitError(t(form.error))
      setStatus('error')
    } finally {
      submittingRef.current = false
      turnstileRef.current?.reset()
    }
  }

  const isLight = false
  const pillFieldClass = formPillFieldClass(isLight)
  const fieldLabelClass = 'text-white/60'

  return createPortal(
    <div
      className="fixed inset-0 z-[220] flex items-center justify-center overflow-hidden overscroll-none p-4 sm:p-6"
      dir={isRtl ? 'rtl' : 'ltr'}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <button
        type="button"
        aria-label={t(form.close)}
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/70 backdrop-blur-sm"
      />

      <div className="relative max-h-[90vh] min-w-0 w-full max-w-[600px] overflow-hidden rounded-[10px] border border-white/10 bg-coal-900 shadow-[0_30px_80px_rgba(0,0,0,0.5)]">
        <button
          type="button"
          onClick={onClose}
          aria-label={t(form.close)}
          className="absolute top-4 end-4 z-10 flex h-9 w-9 items-center justify-center rounded-full text-white/60 transition-colors hover:bg-white/10 hover:text-white"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M12 4 4 12M4 4l8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>
        <div
          data-modal-scroll
          className="faq-accordion-scroll max-h-[90vh] min-w-0 w-full overflow-x-hidden overflow-y-auto overscroll-contain p-5 sm:p-7"
        >

        {status !== 'success' && (
          <h2 id={titleId} className="mb-4 max-w-[85%] font-semibold normal-case tracking-normal text-[22px] leading-snug text-gold-100 sm:text-[24px]">
            {t(form.title)}
          </h2>
        )}

        {status === 'success' ? (
          <div className="py-6 text-center" role="status" aria-live="polite">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-green-500 text-white">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="m5 13 4 4L19 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <p className="text-white/85">{t(form.success)}</p>
            {ticketId ? (
              <p className="mt-3 text-sm text-gold-500">
                {t(form.ackTicket).split('{id}')[0]}
                <span dir="ltr">{ticketId}</span>
                {t(form.ackTicket).split('{id}')[1]}
              </p>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="mt-6 rounded-[40px] border border-gold-500 px-8 py-3 text-sm uppercase tracking-widest text-gold-500 transition-colors hover:bg-gold-500 hover:text-coal-900"
            >
              {t(form.close)}
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="flex flex-col gap-4"
            noValidate
            aria-busy={status === 'sending' || undefined}
          >
            <fieldset
              disabled={status === 'sending'}
              className={`m-0 flex min-w-0 max-w-full flex-col gap-4 border-0 p-0 ${
                status === 'sending' ? 'opacity-70' : ''
              }`}
            >
              <legend className="sr-only">{t(form.title)}</legend>
              <ContactHoneypotField idPrefix="contact-modal" />

              <div className="flex flex-col gap-1.5">
                <FormPillShell isLight={isLight} clip hasError={Boolean(fieldErrors.name || fieldErrors.email)}>
                  <div className="relative min-w-0 flex-1">
                    <label htmlFor="contact-modal-name" className="sr-only">
                      {t(form.name)}
                    </label>
                    <input
                      ref={firstFieldRef}
                      id="contact-modal-name"
                      name="name"
                      type="text"
                      required
                      value={values.name}
                      onChange={handleChange}
                      placeholder={requiredPlaceholder(t(form.name))}
                      className={pillFieldClass}
                      autoComplete="name"
                      autoCapitalize="words"
                      enterKeyHint="next"
                      aria-required="true"
                      aria-invalid={Boolean(fieldErrors.name) || undefined}
                      aria-describedby={fieldErrors.name ? 'contact-modal-name-error' : undefined}
                    />
                  </div>
                  <FormPillDivider isLight={isLight} />
                  <div
                    className={`relative min-w-0 flex-1 border-t sm:border-t-0 ${
                      isLight ? 'border-coal-900/15' : 'border-white/15'
                    }`}
                  >
                    <label htmlFor="contact-modal-email" className="sr-only">
                      {t(form.email)}
                    </label>
                    <input
                      id="contact-modal-email"
                      name="email"
                      type="email"
                      inputMode="email"
                      required
                      value={values.email}
                      onChange={handleChange}
                      placeholder={requiredPlaceholder(t(form.email))}
                      className={pillFieldClass}
                      autoComplete="email"
                      autoCapitalize="off"
                      autoCorrect="off"
                      spellCheck={false}
                      enterKeyHint="next"
                      aria-required="true"
                      aria-invalid={Boolean(fieldErrors.email) || undefined}
                      aria-describedby={fieldErrors.email ? 'contact-modal-email-error' : undefined}
                    />
                  </div>
                </FormPillShell>
                {fieldErrors.name ? (
                  <p id="contact-modal-name-error" role="alert" className="m-0 text-sm text-erythro-500">
                    {fieldErrorMessage('name')}
                  </p>
                ) : null}
                {fieldErrors.email ? (
                  <p id="contact-modal-email-error" role="alert" className="m-0 text-sm text-erythro-500">
                    {fieldErrorMessage('email')}
                  </p>
                ) : null}
              </div>

              <div className="relative z-20 flex flex-col gap-1.5">
                <FormPillShell isLight={isLight}>
                  <PhoneE164Field
                    id="contact-modal-phone"
                    locale={locale}
                    value={values.phone}
                    onChange={handlePhoneChange}
                    placeholder={t(form.phone)}
                    variant="pill"
                    required={false}
                    isLight={isLight}
                  />
                </FormPillShell>
              </div>

              <div className="flex flex-col gap-1.5">
                <FormPillShell isLight={isLight} clip tall hasError={Boolean(fieldErrors.message)}>
                  <label htmlFor="contact-modal-message" className="sr-only">
                    {t(form.message)}
                  </label>
                  <textarea
                    id="contact-modal-message"
                    name="message"
                    required
                    value={values.message}
                    onChange={handleChange}
                    placeholder={requiredPlaceholder(t(form.message))}
                    rows={3}
                    className={`${formPillTextareaClass(isLight)} overflow-x-hidden break-words`}
                    enterKeyHint="send"
                    aria-required="true"
                    aria-invalid={Boolean(fieldErrors.message) || status === 'error' || undefined}
                    aria-describedby={
                      fieldErrors.message
                        ? 'contact-modal-message-error'
                        : status === 'error'
                          ? errorId
                          : undefined
                    }
                  />
                </FormPillShell>
                {fieldErrors.message ? (
                  <p id="contact-modal-message-error" role="alert" className="m-0 text-sm text-erythro-500">
                    {fieldErrorMessage('message')}
                  </p>
                ) : null}
              </div>

              <p className={`m-0 px-1 text-xs ${fieldLabelClass}`}>
                <span className="text-erythro-500" aria-hidden="true">
                  *
                </span>
                {' — '}
                {t(form.fieldRequired)}
              </p>

              {status === 'error' && (
                <p id={errorId} role="alert" className="text-sm text-erythro-500">
                  {submitError || t(form.error)}
                </p>
              )}

              <ContactPrivacyConsent
                locale={locale}
                theme="dark"
                idPrefix="contact-modal"
                checked={privacyConsent}
                showRequiredError={consentError}
                disabled={status === 'sending'}
                onCheckedChange={(next) => {
                  setPrivacyConsent(next)
                  if (next) setConsentError(false)
                }}
              />

              <TurnstileField
                ref={turnstileRef}
                action={source}
                theme="dark"
                locale={locale}
                onToken={setTurnstileToken}
              />

              <div className="pt-1">
                <button type="submit" className={FORM_SUBMIT_CLASS}>
                  {status === 'sending' ? (
                    <>
                      <ContactSendSpinner className="h-[18px] w-[18px] shrink-0" />
                      <span>{t(form.sending)}</span>
                    </>
                  ) : (
                    t(form.submit)
                  )}
                </button>
              </div>
            </fieldset>
            {status === 'sending' ? (
              <p className="sr-only" role="status" aria-live="polite">
                {t(form.sending)}
              </p>
            ) : null}
          </form>
        )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
