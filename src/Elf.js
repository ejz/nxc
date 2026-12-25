import bufferCursor from './utils/buffer/bufferCursor.js';

export const entry = 0x80000000;

export default class Elf {
    constructor(arch) {
        this.arch = arch;
        this.codeSegmentBuffer = Buffer.from([]);
        this.dataSegmentBuffer = Buffer.from([]);
    }

    setCodeSegmentBuffer(buffer) {
        this.codeSegmentBuffer = buffer;
    }

    setDataSegmentBuffer(buffer) {
        this.dataSegmentBuffer = buffer;
    }

    toBuffer() {
        return Buffer.concat([
            this.getHeader(),
            this.codeSegmentBuffer,
            this.dataSegmentBuffer,
        ]);
    }

    getHeader() {
        let codeSize = this.codeSegmentBuffer.length;
        let dataSize = this.dataSegmentBuffer.length;
        let e_phentsize = 0x20;
        let e_phoff = 0x40;
        let e_phnum = 2;
        let size = e_phoff + e_phnum * e_phentsize;
        let buffer = Buffer.alloc(size, 0);
        let cursor = bufferCursor(buffer);
        let sections = [
            {
                p_type: 1, // PT_LOAD
                p_offset: 0,
                p_vaddr: entry,
                p_paddr: entry,
                p_filesz: size + codeSize,
                p_memsz: size + codeSize,
                p_flags: 0x1 + 0x4, // x - 0x1, w - 0x2, r - 0x4
                p_align: 0x1000,
            },
            {
                p_type: 1, // PT_LOAD
                p_offset: size + codeSize,
                p_vaddr: size + codeSize + entry,
                p_paddr: size + codeSize + entry,
                p_filesz: dataSize,
                p_memsz: dataSize,
                p_flags: 0x2 + 0x4, // x - 0x1, w - 0x2, r - 0x4
                p_align: 0x1000,
            },
        ];
        //
        cursor.u8(0x7f);
        cursor.u8('E'.charCodeAt());
        cursor.u8('L'.charCodeAt());
        cursor.u8('F'.charCodeAt());
        cursor.u8(0x1); // 32-bit
        cursor.u8(0x1); // little-endian
        cursor.u8(0x1); // 1 version
        //
        cursor.move(0x10);
        cursor.u16(0x2); // e_type (ET_EXEC)
        cursor.u16(0x3); // e_machine (x86)
        cursor.u32(1); // e_version
        cursor.u32(entry + size); // e_entry
        cursor.u32(e_phoff); // e_phoff
        cursor.u32(0); // e_shoff
        cursor.u32(0); // e_flags
        cursor.u16(52); // e_ehsize (52 = 32-bit)
        cursor.u16(e_phentsize); // e_phentsize
        cursor.u16(e_phnum); // e_phnum
        cursor.u16(40); // e_shentsize (40 = 32-bit)
        cursor.u16(0); // e_shnum
        cursor.u16(0); // e_shstrndx
        //
        for (let i = 0; i < sections.length; i++) {
            let section = sections[i];
            cursor.move(e_phoff + i * e_phentsize);
            cursor.u32(section.p_type);
            cursor.u32(section.p_offset);
            cursor.u32(section.p_vaddr);
            cursor.u32(section.p_paddr);
            cursor.u32(section.p_filesz);
            cursor.u32(section.p_memsz);
            cursor.u32(section.p_flags);
            cursor.u32(section.p_align);
        }
        //
        return buffer;
    }
}
