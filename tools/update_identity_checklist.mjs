import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const extractedRoot = process.argv[2];

if (!extractedRoot) {
  throw new Error('Usage: node tools/update_identity_checklist.mjs <extracted-xlsx-directory>');
}

const apiPath = join(extractedRoot, 'xl', 'worksheets', 'sheet1.xml');
const typesPath = join(extractedRoot, 'xl', 'worksheets', 'sheet2.xml');

const escapeXml = (value) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function cellText(row, column) {
  const cell = row.match(new RegExp(`<c r="${column}\\d+"[^>]*>([\\s\\S]*?)<\\/c>`))?.[1] ?? '';

  return cell.match(/<t[^>]*>([\s\S]*?)<\/t>/)?.[1] ?? cell.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? '';
}

function replaceCellText(row, column, value) {
  const escaped = escapeXml(value);

  return row
    .replace(
      new RegExp(`(<c r="${column}\\d+"[^>]*>)[\\s\\S]*?(<\\/c>)`),
      `$1<is><t>${escaped}</t></is>$2`,
    )
    .replace(new RegExp(`(<c r="${column}\\d+"[^>]*) t="[^"]*"`), '$1 t="inlineStr"');
}

function makeRow(values) {
  const cells = values
    .map((value, index) => {
      const column = String.fromCharCode(65 + index);

      if (index === 0) {
        return `<c r="${column}0" s="20" t="n"><v>${value}</v></c>`;
      }

      return `<c r="${column}0" s="16" t="inlineStr"><is><t>${escapeXml(value)}</t></is></c>`;
    })
    .join('');

  return `<row r="0" ht="42" customHeight="1">${cells}</row>`;
}

let apiXml = readFileSync(apiPath, 'utf8');
const sheetDataMatch = apiXml.match(/<sheetData>([\s\S]*?)<\/sheetData>/);

if (!sheetDataMatch) {
  throw new Error('API sheetData not found');
}

const rows = [...sheetDataMatch[1].matchAll(/<row\b[\s\S]*?<\/row>/g)].map((match) => match[0]);
const header = rows[0];
const output = [];

for (let row of rows.slice(1)) {
  const endpoint = cellText(row, 'D');
  const method = cellText(row, 'E');

  if (
    (endpoint === '/api/v1/roles' && method === 'POST') ||
    (endpoint === '/api/v1/roles/:id' && method === 'PATCH')
  ) {
    continue;
  }

  if (endpoint === '/api/v1/auth/login') {
    row = replaceCellText(
      row,
      'H',
      '{ success:true; data: AuthResponse { accessToken:string; refreshToken:string; user:UserResponse } }',
    );
  }

  if (endpoint === '/api/v1/auth/change-password') {
    row = replaceCellText(row, 'H', '{ success:true; message:string }');
    row = replaceCellText(
      row,
      'I',
      'After changing the password, revoke all access tokens and refresh tokens belonging to the user.',
    );
  }

  row = row.replaceAll('role: {id:UUID; name:string}', 'role: string');
  output.push(row);

  if (endpoint === '/api/v1/auth/change-password') {
    output.push(
      makeRow([
        '0',
        'Auth',
        'Đăng xuất',
        '/api/v1/auth/logout',
        'POST',
        'Authenticated',
        '{ refreshToken:string }',
        '{ success:true; message:string }',
        'Revoke the supplied refresh token and the current access token.',
      ]),
    );
    output.push(
      makeRow([
        '0',
        'Auth',
        'Quên mật khẩu',
        '/api/v1/auth/forgot-password',
        'POST',
        'Public',
        '{ email:string }',
        '{ success:true; message:string }',
        'Always return the same message; email a short-lived, single-use reset token when the account exists.',
      ]),
    );
    output.push(
      makeRow([
        '0',
        'Auth',
        'Đặt lại mật khẩu',
        '/api/v1/auth/reset-password/:token',
        'POST',
        'Public',
        '{ token:string; newPassword:string }',
        '{ success:true; message:string }',
        'Consume a valid reset token, change the password, then revoke all access and refresh tokens of the user.',
      ]),
    );
    output.push(
      makeRow([
        '0',
        'Auth',
        'Làm mới token',
        '/api/v1/auth/refresh',
        'POST',
        'Public',
        '{ refreshToken:string }',
        '{ success:true; data: AuthResponse { accessToken:string; refreshToken:string; user:UserResponse } }',
        'Rotate the refresh token; reject expired, revoked, reused, or inactive-user sessions.',
      ]),
    );
  }
}

const renumbered = output.map((row, index) => {
  const sheetRow = index + 2;
  const sequence = index + 1;
  let updated = row.replace(/<row r="\d+"/, `<row r="${sheetRow}"`);

  updated = updated.replace(/r="([A-I])\d+"/g, `r="$1${sheetRow}"`);
  updated = updated.replace(/(<c r="A\d+"[^>]*>[\s\S]*?<v>)\d+(<\/v>)/, `$1${sequence}$2`);

  return updated;
});
const maxRow = renumbered.length + 1;

apiXml = apiXml
  .replace(/<dimension ref="A1:I\d+"\/>/, `<dimension ref="A1:I${maxRow}"/>`)
  .replace(
    /<sheetData>[\s\S]*?<\/sheetData>/,
    `<sheetData>${header}${renumbered.join('')}</sheetData>`,
  );
writeFileSync(apiPath, apiXml);

let typesXml = readFileSync(typesPath, 'utf8');

typesXml = typesXml
  .replaceAll(
    '{ accessToken: string; user: UserResponse }',
    '{ accessToken:string; refreshToken:string; user:UserResponse }',
  )
  .replaceAll('role: {id:UUID; name:string}', 'role: string');
writeFileSync(typesPath, typesXml);

console.log(`Updated checklist: ${renumbered.length} APIs`);
