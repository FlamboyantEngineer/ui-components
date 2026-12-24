// Sample signatures, one drawn and one loaded from a picture.

import type {
  DrawnSignature,
  ImageSignature,
} from '../src/components/signature-pad/signature-pad.js';

export const drawing: DrawnSignature = {
  kind: 'drawn',
  width: 600,
  height: 200,
  paths: ['M10 10 L50 40', 'M60 20 L90 20'],
};

export const signatureImage: ImageSignature = {
  kind: 'image',
  src: 'data:image/png;base64,iVBORw0KGgo=',
  type: 'image/png',
  width: 96,
  height: 32,
};
