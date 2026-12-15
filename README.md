![Invoice Editor, with the form filled and the paper previewed](screenshot.png)

# Invoice Editor

Write an invoice in the browser and download a PDF. The draft stays on your device.

The app is hosted at [invoices.lostcause.dev](https://invoices.lostcause.dev/). You can also run it locally.

## Use it

1. Open the [hosted app](https://invoices.lostcause.dev/), or run it locally. You need Node.js 20 or newer for the local app.

   ```sh
   npm install
   npm run dev
   ```

   Open http://127.0.0.1:4321.
2. Fill in your business, the customer, the invoice number and dates, and the line items. **Fill example** loads a fictional invoice you can replace.
3. Pick a theme. Classic, Paper, Ink, and Forest change the colors and the font. Accent, ink, and paper can be changed on the theme you are using. Those colors are saved in this browser.
4. Download the PDF. The file is built in this browser. Nothing on the invoice is uploaded.

## What the PDF contains

The page is A4. It includes your business, the customer, line items with quantity, unit price, and tax, the totals, payment details, and notes. A logo, if you add one, is a PNG or JPEG up to 150 KB.

The download is named from the invoice number, such as `invoice-INV-2023-0001.pdf`. With no number, the file is `invoice.pdf`.

Any three-letter currency code is shown as written. An invalid code is shown as USD.

The draft stays in this browser until you clear it or remove site data. A private window, another device, or a cleared browser does not have a copy. There is no account and no server copy. The tool does not check tax numbers or whether a field is legally required.

## Develop

```sh
npm run build
npm run preview
```

`npm run build` writes the static site to `dist/`. `npm run preview` serves that build at http://127.0.0.1:4321.

## Author

I build this alongside the other open-source projects I write about at [Lost Cause Publication](https://lostcause.dev) and list on [razvan.page](https://razvan.page).

See [CONTRIBUTING.md](CONTRIBUTING.md) to propose a change. Bug reports go to [GitHub issues](https://github.com/LostCausePublication/invoices.lostcause.dev/issues). Security reports use [SECURITY.md](SECURITY.md).

This project is released under the [MIT license](LICENSE). Participation is covered by the [code of conduct](CODE_OF_CONDUCT.md).
