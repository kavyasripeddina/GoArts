// The ID part of the form, shared by customers and artists
import { useState } from 'react';
import toast from 'react-hot-toast';
import { FileText, Upload } from 'lucide-react';
import { prepareIdFile } from './idFile';
import './verification.css';

const ID_TYPES = [
  { value: 'Aadhaar (UIDAI)', label: 'Aadhaar card', hint: '12-digit number' },
  { value: 'PAN Card', label: 'PAN card', hint: 'ABCDE1234F' },
  { value: 'Passport', label: 'Passport', hint: 'Passport number' },
  { value: 'Voter ID', label: 'Voter ID', hint: 'Voter ID number' },
  { value: 'Driving Licence', label: 'Driving licence', hint: 'Licence number' },
];

const groupAadhaar = (value) => value.replace(/\D/g, '').slice(0, 12).replace(/(\d{4})(?=\d)/g, '$1 ');

/** `onFile` describes what was sent before: { idType, number, fileName }, or null. */
export default function IdFields({ value, onChange, onFile }) {
  const [reading, setReading] = useState(false);
  const isAadhaar = value.idType === 'Aadhaar (UIDAI)';
  const sameType = onFile?.idType === value.idType;
  const type = ID_TYPES.find((t) => t.value === value.idType) || ID_TYPES[0];

  const pickFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setReading(true);
    try {
      onChange({ file: await prepareIdFile(file) });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setReading(false);
    }
  };

  return (
    <div className="vf-fields">
      <label className="form-group">
        <span className="form-label">ID type</span>
        <select className="form-select" value={type.value} onChange={(e) => onChange({ idType: e.target.value, idNumber: '' })}>
          {ID_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </label>

      <label className="form-group">
        <span className="form-label">ID number</span>
        <input
          className="form-input"
          inputMode={isAadhaar ? 'numeric' : 'text'}
          autoComplete="off"
          autoCapitalize="characters"
          placeholder={sameType ? `Keep ${onFile.number}` : type.hint}
          value={value.idNumber}
          onChange={(e) => onChange({ idNumber: isAadhaar ? groupAadhaar(e.target.value) : e.target.value.toUpperCase() })}
          required={!sameType}
        />
      </label>

      <label className="form-group vf-wide">
        <span className="form-label">Full name, exactly as on the ID</span>
        <input className="form-input" autoComplete="name" value={value.legalName} onChange={(e) => onChange({ legalName: e.target.value })} required minLength={2} />
      </label>

      <div className="form-group vf-wide">
        <span className="form-label">Photo or PDF of your ID</span>
        <label className="vf-drop">
          {value.file?.isImage ? <img src={value.file.dataUrl} alt="Your ID" /> : value.file ? <FileText size={28} /> : <Upload size={22} />}
          <span className="vf-drop__text">
            <strong>{reading ? 'Opening your file…' : value.file ? value.file.name : sameType && onFile.fileName ? 'Keep the file you sent, or choose a new one' : 'Take a photo or choose a file'}</strong>
            <small>{value.file ? 'Tap to change it' : 'The name, photo and number must be easy to read. JPG, PNG, WEBP or PDF.'}</small>
          </span>
          <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={pickFile} disabled={reading} />
        </label>
        <small className="vf-note">Only GoArts admins can open this file. We show only the last 4 characters of your number.</small>
      </div>
    </div>
  );
}
