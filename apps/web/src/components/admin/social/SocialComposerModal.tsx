'use client';
import React from 'react';

export function SocialComposerModal({ onClose, permissions }: { onClose: () => void, permissions: string[] }) {
  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50">
      <div className="bg-gray-900 p-6 rounded-lg w-full max-w-2xl">
        <h2 className="text-xl font-bold mb-4">Compose Social Post</h2>
        <div className="text-sm font-bold text-yellow-500 mb-4">PREVIEW — NOT PUBLISHED</div>
        <textarea className="w-full bg-gray-800 p-3 rounded text-white" rows={4} placeholder="Caption..."></textarea>
        <div className="mt-4 flex gap-2 justify-end">
          <button onClick={onClose} className="px-4 py-2 text-gray-400">Cancel</button>
          <button className="bg-gray-700 text-white px-4 py-2 rounded">Save Draft</button>
          {permissions.includes('social.post.publish') && (
            <button className="bg-red-600 text-white px-4 py-2 rounded">Approve & Publish Now</button>
          )}
        </div>
      </div>
    </div>
  );
}
