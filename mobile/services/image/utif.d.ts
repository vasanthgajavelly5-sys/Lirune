export interface TiffIfd {
  width: number;
  height: number;
  t274?: number[];
  [tag: string]: unknown;
}

declare const UTIF: {
  decode(buffer: ArrayBuffer | Uint8Array): TiffIfd[];
  decodeImage(buffer: ArrayBuffer | Uint8Array, ifd: TiffIfd, ifds?: TiffIfd[]): void;
  toRGBA8(ifd: TiffIfd): Uint8Array;
};

export default UTIF;
