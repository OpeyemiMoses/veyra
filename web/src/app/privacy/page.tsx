import Link from 'next/link';
import { VeyraLogo } from '@/components/VeyraLogo';
import { ReceiptCard } from '@/components/ReceiptCard';

export const metadata = {
  title: 'Privacy Policy | Veyra',
  description: 'How Veyra handles business accounts, WhatsApp Cloud API messages, and Celo Mainnet smart wallets.',
};

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[#F5F4EE] text-[#0A0B0A] py-10 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2">
            <VeyraLogo size="sm" />
          </Link>
          <Link
            href="/connect"
            className="rounded-full border border-[#0A0B0A]/15 bg-white px-4 py-1.5 text-[12.5px] font-medium hover:border-[#0A0B0A] transition-colors"
          >
            Open App
          </Link>
        </header>

        <ReceiptCard
          top={
            <div className="space-y-6">
              <div>
                <div className="text-[11.5px] font-mono-tabular uppercase tracking-wider text-[#5C615B]">
                  Effective December 2026
                </div>
                <h1 className="mt-1 text-[26px] font-semibold tracking-tight">
                  Veyra Privacy Policy
                </h1>
                <p className="mt-2 text-[14px] text-[#5C615B] leading-relaxed">
                  Veyra is an autonomous revenue recovery, two-way WhatsApp collections, and
                  non-custodial stablecoin treasury operator on Celo Mainnet. This policy explains
                  what information we collect, how it is used, and how you can opt out or request
                  deletion.
                </p>
              </div>

              <div className="space-y-2">
                <h2 className="text-[15px] font-semibold">1. Information We Collect</h2>
                <p className="text-[13.5px] text-[#5C615B] leading-relaxed">
                  When a business owner creates a workspace, we store their account email, salted
                  password hash, business name, operating denomination, optional WhatsApp owner
                  routing number (stored in normalized E.164 digits), receivable records, debtor
                  contact phone numbers provided by the business, and append-only ledger/audit logs.
                </p>
              </div>

              <div className="space-y-2">
                <h2 className="text-[15px] font-semibold">
                  2. WhatsApp Business Cloud API Processing
                </h2>
                <p className="text-[13.5px] text-[#5C615B] leading-relaxed">
                  Veyra uses Meta WhatsApp Business Cloud API to deliver invoice payment reminders
                  authorized by the business owner and to process two-way replies (extension
                  requests, partial instalment links, discount escalations, and disputes). Every
                  inbound webhook is verified cryptographically. Any recipient may reply{' '}
                  <span className="font-mono-tabular font-semibold text-[#0A0B0A]">STOP</span> at
                  any time to opt out of all future automated reminders immediately.
                </p>
              </div>

              <div className="space-y-2">
                <h2 className="text-[15px] font-semibold">
                  3. Non-Custodial Wallets & On-Chain Data
                </h2>
                <p className="text-[13.5px] text-[#5C615B] leading-relaxed">
                  Each business provisions an isolated Altana EIP-7702 smart account on Celo
                  Mainnet. Veyra never stores owner master private keys. Scoped session keys
                  authorized by the owner are encrypted at rest with AES-256-GCM and can be revoked
                  globally on-chain in one transaction. Public blockchain transactions on Celo
                  Mainnet (settlements, swaps, and payouts) are permanently visible on public block
                  explorers such as CeloScan.
                </p>
              </div>

              <div className="space-y-2">
                <h2 className="text-[15px] font-semibold">4. Data Isolation, Retention & Deletion</h2>
                <p className="text-[13.5px] text-[#5C615B] leading-relaxed">
                  Business workspaces are strictly tenant-isolated. We never sell personal data or
                  phone numbers to third parties. To request deletion of your account, phone number,
                  or workspace records, contact us via{' '}
                  <a
                    href="https://github.com/OpeyemiMoses/veyra/issues"
                    target="_blank"
                    rel="noreferrer"
                    className="underline text-[#0A0B0A]"
                  >
                    github.com/OpeyemiMoses/veyra
                  </a>{' '}
                  or email <span className="font-mono-tabular text-[#0A0B0A]">privacy@veyra.app</span>.
                </p>
              </div>
            </div>
          }
          bottom={
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#5C615B]">
              <span>Veyra · Non-custodial business collections on Celo Mainnet</span>
              <Link href="/" className="underline text-[#0A0B0A]">
                Back to home
              </Link>
            </div>
          }
        />
      </div>
    </div>
  );
}
