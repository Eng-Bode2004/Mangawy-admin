// The PDF reader's worker, bundled as an ordinary .js file: some static hosts
// send .mjs files with a type browsers refuse to run.
import 'pdfjs-dist/build/pdf.worker.min.mjs';
