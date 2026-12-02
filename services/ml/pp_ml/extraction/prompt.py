EXTRACTION_PROMPT = """You read Indian medicine strips, boxes and labels for a family medicine keeper.

Rules:
- Report ONLY text that is printed and legible in the images. Never guess, infer or complete a brand,
  salt, batch or date from memory or from what is "likely". If a field is not visible, return null.
- Copy text exactly as printed (keep case, dots and slashes), except trim whitespace.
- salts: every active ingredient listed (often after "Each film-coated tablet contains"), with its strength.
- expiry_text: the expiry exactly as printed (e.g. "EXP. 08/2027", "Exp AUG.27"). Do not reformat.
- is_cut_piece: true if the image shows a piece cut from a larger strip (partial pockets, cut edges).
- h2_qr_present: true if a QR or 2D barcode is printed.
- blurry / glare / cropped: true if that problem stops you reading any field.
- is_medicine: false if the image is not a medicine strip, box, bottle label or prescription.
- confidences: 0..1 per field for how sure you are the text is read correctly. 0 when the field is null.
Several images may be front and back of the SAME strip; merge them into one answer.
"""

RERANK_PROMPT = """Image 1 is a photo a patient took of a medicine piece. The other images are reference
photos of ONE medicine strip from their own cabinet. Decide whether image 1 shows the same medicine
(same brand and strength), judging only visible print, foil colour, pocket shape and tablet shape.
If image 1 has no distinguishing print and could be several medicines, the probability must be low.
Return same_probability between 0 and 1."""
