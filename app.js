const Storage = {
    RECORDS_KEY: 'calligraphy_records',
    COPYBOOKS_KEY: 'calligraphy_copybooks',

    getRecords() {
        const data = localStorage.getItem(this.RECORDS_KEY);
        return data ? JSON.parse(data) : [];
    },

    saveRecords(records) {
        localStorage.setItem(this.RECORDS_KEY, JSON.stringify(records));
    },

    addRecord(record) {
        const records = this.getRecords();
        records.push(record);
        this.saveRecords(records);
        return record;
    },

    deleteRecord(id) {
        const records = this.getRecords();
        const filtered = records.filter(r => r.id !== id);
        this.saveRecords(filtered);
    },

    getRecordByDate(date) {
        const records = this.getRecords();
        return records.find(r => r.date === date);
    },

    getRecordById(id) {
        const records = this.getRecords();
        return records.find(r => r.id === id);
    },

    getCopybooks() {
        const data = localStorage.getItem(this.COPYBOOKS_KEY);
        return data ? JSON.parse(data) : [];
    },

    addCopybook(copybook) {
        const copybooks = this.getCopybooks();
        if (!copybooks.includes(copybook)) {
            copybooks.unshift(copybook);
            if (copybooks.length > 20) {
                copybooks.pop();
            }
            localStorage.setItem(this.COPYBOOKS_KEY, JSON.stringify(copybooks));
        }
    }
};

const RecordManager = {
    VALID_RATINGS: ['excellent', 'good', 'fair', 'poor'],

    generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2);
    },

    isValidRating(rating) {
        return this.VALID_RATINGS.includes(rating);
    },

    createRecord(data) {
        if (!this.isValidRating(data.rating)) {
            throw new Error('无效的自评等级');
        }
        return {
            id: this.generateId(),
            date: data.date,
            copybook: data.copybook,
            duration: parseInt(data.duration),
            quantity: parseInt(data.quantity),
            quantityType: data.quantityType,
            rating: data.rating,
            note: data.note || '',
            createdAt: Date.now()
        };
    },

    addRecord(data) {
        if (!this.isValidRating(data.rating)) {
            throw new Error('无效的自评等级');
        }
        const record = this.createRecord(data);
        Storage.addRecord(record);
        Storage.addCopybook(data.copybook);
        return record;
    },

    deleteRecord(id) {
        Storage.deleteRecord(id);
    },

    getRecords() {
        return Storage.getRecords().sort((a, b) => new Date(b.date) - new Date(a.date));
    },

    getRecordByDate(date) {
        return Storage.getRecordByDate(date);
    },

    getRecordById(id) {
        return Storage.getRecordById(id);
    },

    getCopybooks() {
        return Storage.getCopybooks();
    }
};

const Statistics = {
    getStreakDays() {
        const records = Storage.getRecords();
        const recordDates = new Set(records.map(r => r.date));
        let streak = 0;
        const today = new Date();
        
        for (let i = 0; i < 365; i++) {
            const date = new Date(today);
            date.setDate(today.getDate() - i);
            const dateStr = date.toISOString().split('T')[0];
            
            if (recordDates.has(dateStr)) {
                streak++;
            } else if (i === 0) {
                continue;
            } else {
                break;
            }
        }
        
        return streak;
    },

    getLast21DaysRecords() {
        const records = Storage.getRecords();
        const recordMap = {};
        records.forEach(r => {
            recordMap[r.date] = r;
        });

        const days = [];
        const today = new Date();
        
        for (let i = 20; i >= 0; i--) {
            const date = new Date(today);
            date.setDate(today.getDate() - i);
            const dateStr = date.toISOString().split('T')[0];
            
            days.push({
                date: dateStr,
                record: recordMap[dateStr] || null
            });
        }
        
        return days;
    }
};

const HeatMap = {
    canvas: null,
    ctx: null,
    cellSize: 24,
    cellGap: 4,
    cols: 21,
    rows: 1,
    days: [],
    selectedDate: null,

    init() {
        this.canvas = document.getElementById('heatmapCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.resize();
        this.bindEvents();
        this.render();
    },

    resize() {
        const container = this.canvas.parentElement;
        const containerWidth = container.clientWidth;
        const totalWidth = this.cols * (this.cellSize + this.cellGap) - this.cellGap;
        
        if (totalWidth > containerWidth) {
            this.cellSize = Math.floor((containerWidth + this.cellGap) / this.cols) - this.cellGap;
        }
        
        this.canvas.width = this.cols * (this.cellSize + this.cellGap) - this.cellGap;
        this.canvas.height = this.cellSize + 20;
    },

    bindEvents() {
        this.canvas.addEventListener('click', (e) => this.handleClick(e));
        this.canvas.addEventListener('mousemove', (e) => this.handleHover(e));
        window.addEventListener('resize', () => {
            this.resize();
            this.render();
        });
    },

    handleClick(e) {
        const rect = this.canvas.getBoundingClientRect();
        const scaleX = this.canvas.width / rect.width;
        const scaleY = this.canvas.height / rect.height;
        const x = (e.clientX - rect.left) * scaleX;
        const y = (e.clientY - rect.top) * scaleY;
        
        const col = Math.floor(x / (this.cellSize + this.cellGap));
        
        if (col >= 0 && col < this.days.length) {
            const day = this.days[col];
            if (day.record) {
                UI.showDetailModal(day.record);
            }
        }
    },

    handleHover(e) {
        const rect = this.canvas.getBoundingClientRect();
        const scaleX = this.canvas.width / rect.width;
        const x = (e.clientX - rect.left) * scaleX;
        
        const col = Math.floor(x / (this.cellSize + this.cellGap));
        
        this.canvas.style.cursor = (col >= 0 && col < this.days.length && this.days[col].record) ? 'pointer' : 'default';
    },

    getColorByDuration(duration) {
        if (!duration || duration === 0) return '#e5e7eb';
        if (duration <= 15) return '#9ca3af';
        if (duration <= 30) return '#6b7280';
        if (duration <= 60) return '#374151';
        return '#111827';
    },

    render() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.days = Statistics.getLast21DaysRecords();

        this.days.forEach((day, index) => {
            const x = index * (this.cellSize + this.cellGap);
            const y = 0;
            const color = day.record ? this.getColorByDuration(day.record.duration) : '#e5e7eb';
            
            this.ctx.fillStyle = color;
            this.ctx.beginPath();
            this.ctx.roundRect(x, y, this.cellSize, this.cellSize, 3);
            this.ctx.fill();

            if (this.isToday(day.date)) {
                this.ctx.strokeStyle = '#c41e3a';
                this.ctx.lineWidth = 2;
                this.ctx.beginPath();
                this.ctx.roundRect(x - 1, y - 1, this.cellSize + 2, this.cellSize + 2, 4);
                this.ctx.stroke();
            }
        });

        this.ctx.fillStyle = '#6b7280';
        this.ctx.font = '10px sans-serif';
        this.ctx.textAlign = 'center';
        
        const startDate = new Date(this.days[0].date);
        const endDate = new Date(this.days[this.days.length - 1].date);
        
        this.ctx.fillText(
            `${startDate.getMonth() + 1}/${startDate.getDate()} - ${endDate.getMonth() + 1}/${endDate.getDate()}`,
            this.canvas.width / 2,
            this.cellSize + 14
        );
    },

    isToday(dateStr) {
        const today = new Date().toISOString().split('T')[0];
        return dateStr === today;
    }
};

const UI = {
    currentDetailRecord: null,

    init() {
        this.bindEvents();
        this.render();
    },

    bindEvents() {
        document.getElementById('addRecordBtn').addEventListener('click', () => this.showFormModal());
        document.getElementById('closeFormBtn').addEventListener('click', () => this.hideFormModal());
        document.getElementById('cancelFormBtn').addEventListener('click', () => this.hideFormModal());
        document.getElementById('closeDetailBtn').addEventListener('click', () => this.hideDetailModal());
        document.getElementById('deleteRecordBtn').addEventListener('click', () => this.deleteCurrentRecord());
        document.getElementById('recordForm').addEventListener('submit', (e) => this.handleFormSubmit(e));
        
        document.getElementById('formModal').addEventListener('click', (e) => {
            if (e.target.id === 'formModal') this.hideFormModal();
        });
        
        document.getElementById('detailModal').addEventListener('click', (e) => {
            if (e.target.id === 'detailModal') this.hideDetailModal();
        });

        const ratingOptions = document.querySelectorAll('.rating-option');
        ratingOptions.forEach(option => {
            option.addEventListener('click', () => {
                const input = option.querySelector('input');
                if (input) {
                    input.checked = true;
                }
            });
        });
    },

    render() {
        this.updateStreakCount();
        this.renderRecordsList();
        this.updateCopybookList();
        HeatMap.render();
    },

    updateStreakCount() {
        const streak = Statistics.getStreakDays();
        document.getElementById('streakCount').textContent = streak;
    },

    renderRecordsList() {
        const records = RecordManager.getRecords();
        const listEl = document.getElementById('recordsList');
        const emptyEl = document.getElementById('emptyState');

        if (records.length === 0) {
            listEl.innerHTML = '';
            emptyEl.style.display = 'block';
            return;
        }

        emptyEl.style.display = 'none';
        listEl.innerHTML = records.map(record => `
            <div class="record-item" data-id="${record.id}">
                <div class="record-date">${this.formatDate(record.date)}</div>
                <div class="record-copybook">${this.escapeHtml(record.copybook)}</div>
                <div class="record-meta">
                    <span>${record.duration}分钟</span>
                    <span>${record.quantity}${record.quantityType === 'words' ? '字' : '行'}</span>
                    <span class="record-rating rating-${record.rating}">${this.getRatingText(record.rating)}</span>
                </div>
            </div>
        `).join('');

        listEl.querySelectorAll('.record-item').forEach(item => {
            item.addEventListener('click', () => {
                const id = item.dataset.id;
                const record = RecordManager.getRecordById(id);
                if (record) {
                    this.showDetailModal(record);
                }
            });
        });
    },

    updateCopybookList() {
        const copybooks = RecordManager.getCopybooks();
        const datalist = document.getElementById('copybookList');
        datalist.innerHTML = copybooks.map(c => `<option value="${this.escapeHtml(c)}">`).join('');
    },

    showFormModal() {
        const modal = document.getElementById('formModal');
        const dateInput = document.getElementById('dateInput');
        dateInput.value = new Date().toISOString().split('T')[0];
        
        document.getElementById('copybookInput').value = '';
        document.getElementById('durationInput').value = '';
        document.getElementById('quantityInput').value = '';
        document.getElementById('quantityTypeSelect').value = 'words';
        document.querySelector('input[name="rating"][value="excellent"]').checked = true;
        document.getElementById('noteInput').value = '';
        
        modal.classList.add('active');
    },

    hideFormModal() {
        document.getElementById('formModal').classList.remove('active');
    },

    showDetailModal(record) {
        this.currentDetailRecord = record;
        
        const modal = document.getElementById('detailModal');
        const content = document.getElementById('detailContent');
        const title = document.getElementById('detailTitle');
        
        title.textContent = `${this.formatDate(record.date)} 打卡详情`;
        
        content.innerHTML = `
            <div class="detail-item">
                <span class="detail-label">字帖</span>
                <span class="detail-value">${this.escapeHtml(record.copybook)}</span>
            </div>
            <div class="detail-item">
                <span class="detail-label">时长</span>
                <span class="detail-value">${record.duration} 分钟</span>
            </div>
            <div class="detail-item">
                <span class="detail-label">数量</span>
                <span class="detail-value">${record.quantity} ${record.quantityType === 'words' ? '字' : '行'}</span>
            </div>
            <div class="detail-item">
                <span class="detail-label">自评</span>
                <span class="detail-value">
                    <span class="record-rating rating-${record.rating}">${this.getRatingText(record.rating)}</span>
                </span>
            </div>
            ${record.note ? `
            <div class="detail-note">
                <span class="detail-label">备注</span>
                <span class="detail-value">${this.escapeHtml(record.note)}</span>
            </div>
            ` : ''}
        `;
        
        modal.classList.add('active');
    },

    hideDetailModal() {
        document.getElementById('detailModal').classList.remove('active');
        this.currentDetailRecord = null;
    },

    handleFormSubmit(e) {
        e.preventDefault();
        
        const data = {
            date: document.getElementById('dateInput').value,
            copybook: document.getElementById('copybookInput').value.trim(),
            duration: document.getElementById('durationInput').value,
            quantity: document.getElementById('quantityInput').value,
            quantityType: document.getElementById('quantityTypeSelect').value,
            rating: document.querySelector('input[name="rating"]:checked').value,
            note: document.getElementById('noteInput').value.trim()
        };

        if (!data.date || !data.copybook || !data.duration || !data.quantity) {
            alert('请填写完整信息');
            return;
        }

        if (!RecordManager.isValidRating(data.rating)) {
            alert('请选择有效的自评等级');
            return;
        }

        RecordManager.addRecord(data);
        this.hideFormModal();
        this.render();
    },

    deleteCurrentRecord() {
        if (!this.currentDetailRecord) return;
        
        if (confirm('确定要删除这条打卡记录吗？')) {
            RecordManager.deleteRecord(this.currentDetailRecord.id);
            this.hideDetailModal();
            this.render();
        }
    },

    formatDate(dateStr) {
        const date = new Date(dateStr);
        return `${date.getMonth() + 1}月${date.getDate()}日`;
    },

    getRatingText(rating) {
        const map = {
            excellent: '优',
            good: '良',
            fair: '中',
            poor: '差'
        };
        return map[rating] || rating;
    },

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
};

document.addEventListener('DOMContentLoaded', () => {
    HeatMap.init();
    UI.init();
});
