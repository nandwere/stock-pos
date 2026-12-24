# M-Pesa STK Push setup

Server environment (platform = how merchants pay for their plan; merchants add their own keys in Settings > POS Settings):

    APP_URL=https://your-domain               # public https, Safaricom must reach it (APP_BASE_URL still works)
    MPESA_CALLBACK_SECRET=<long random>       # becomes /api/mpesa/callback/<secret>; keep private
    MPESA_SECRET_KEY=<long random>            # encrypts merchants' Daraja keys at rest. Losing it = merchants re-enter keys
    MPESA_ENV=sandbox|production
    MPESA_CONSUMER_KEY= MPESA_CONSUMER_SECRET= MPESA_SHORTCODE= MPESA_PASSKEY=
    MPESA_TRANSACTION_TYPE=CustomerPayBillOnline   # or CustomerBuyGoodsOnline (+ MPESA_PARTY_B=<till>)

Flows
- POS / credit repayment: cashier sends the prompt, the screen polls, then the sale/repayment is saved with `stkPaymentId`.
  Each confirmed prompt can be spent once; its receipt becomes the SalePayment reference.
- Storefront: after "Place order", "Pay now" prompts the customer; the order gets paidAt/paymentRef and delivery records the payment.
- Plan payment: /upgrade sends a prompt to the platform shortcode; the callback settles the invoice and activates the plan.
- Manual M-Pesa entry still works as a fallback everywhere.

Notes: prompts are whole shillings (150.50 prompts 151). If the callback is late, the status poll asks Safaricom (the query API
confirms payment but returns no receipt). Run `npx prisma migrate deploy && npx prisma generate`. Not tested against Safaricom.
