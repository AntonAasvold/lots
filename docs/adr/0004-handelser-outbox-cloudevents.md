# 0004. Händelser via outbox och CloudEvents

- Status: Föreslagen
- Datum: 2026-12-01

## Sammanhang

Källsystem och kundportaler ska få veta när ärenden ändras. Händelser får inte tappas om workern eller mottagaren är nere, och modulerna ska inte dela databas.

## Beslut

Varje ändring av ärende skrivs tillsammans med `ticket_events` och en outbox-rad i **samma databastransaktion**. Workern läser outboxen och levererar webhooks som CloudEvents 1.0 med HMAC-signatur (`X-Signature`). Leverans är minst en gång; mottagaren deduplicerar på CloudEvents-`id`. Omförsök enligt schema (1 min, 5 min, 30 min, 2 h, 12 h).

## Konsekvenser

Tillförlitliga webhooks utan Kafka. Workern måste vara igång. Konsumenter måste tåla dubbletter. Domänregler stannar i kod; outboxen är transport.

## Alternativ

Direkta HTTP-anrop i request-vägen: tappade händelser vid fel. Kafka/NATS från start: för mycket drift för v1.

## Källor

- Petvold ADR 0008 (händelser via outbox och CloudEvents)
- `docs/SPEC.md` (INT-01, INT-03, INT-04, NFR-10)
