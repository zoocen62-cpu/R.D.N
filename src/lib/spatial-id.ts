export const roadIdEncoding = { version: "uint32-offset-v1", offset: 2_147_483_648 } as const;

export function encodeRoadId(value: string): number {
  if (!/^[1-9]\d{9}$/.test(value)) throw new RangeError("invalid_road_identifier");
  const number = Number(value);
  const encoded = number - roadIdEncoding.offset;
  if (!Number.isSafeInteger(number) || encoded < -2_147_483_648 || encoded > 2_147_483_647) {
    throw new RangeError("road_identifier_outside_encoding");
  }
  return encoded;
}

export function decodeRoadId(value: number): string {
  if (!Number.isInteger(value) || value < -2_147_483_648 || value > 2_147_483_647) {
    throw new RangeError("invalid_encoded_road_identifier");
  }
  const source = String(value + roadIdEncoding.offset);
  if (!/^[1-9]\d{9}$/.test(source)) throw new RangeError("invalid_road_identifier");
  return source;
}
